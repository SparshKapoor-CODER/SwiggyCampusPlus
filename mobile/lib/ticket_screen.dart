// One order, from "saved" to "token and bill". Polls the server every 3 seconds, like the cashier screen does.
// The student shows the counter code while the ticket is "open"; once the cashier loads it, the code is not needed.
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'api.dart';
import 'common.dart';
import 'session.dart';

class TicketScreen extends StatefulWidget {
  const TicketScreen({super.key, required this.ticketId});
  final String ticketId;
  @override
  State<TicketScreen> createState() => _TicketScreenState();
}

class _TicketScreenState extends State<TicketScreen> {
  static const _live = ['open', 'at_counter', 'awaiting_payment'];
  Json? _t;
  String? _error;
  bool _busy = false;
  Timer? _timer;
  String? _regNo;
  String? _code;

  ApiClient get _api => context.read<Session>().api;

  // Keep polling while the ticket is live, or paid and not yet collected (a ready order can still be marked
  // collected by the merchant). Polling stops once the order is collected, cancelled or expired.
  bool get _keepPolling {
    final t = _t;
    if (t == null) return true;
    final s = t['status'];
    return _live.contains(s) || (s == 'paid' && const ['new', 'preparing', 'ready'].contains(t['orderStatus']));
  }

  @override
  void initState() {
    super.initState();
    _refresh();
    _timer = Timer.periodic(const Duration(seconds: 3), (_) {
      if (_keepPolling && !_busy) _refresh();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _refresh() async {
    try {
      final t = await _api.ticket(widget.ticketId);
      if (!mounted) return;
      setState(() {
        _t = t;
        _error = null;
        if (t['status'] != 'open') _code = null; // the cashier has loaded it, or it ended
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _showCode() async {
    setState(() { _busy = true; _error = null; });
    try {
      final me = _regNo == null ? await _api.me() : null;
      final r = await _api.shareCode();
      if (!mounted) return;
      setState(() {
        if (me != null) _regNo = me['regNo'] as String?;
        _code = r['code'] as String?;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _act(Future<Json> Function() job) async {
    setState(() { _busy = true; _error = null; });
    try {
      final t = await job();
      if (mounted) setState(() => _t = t);
    } on ApiException catch (e) {
      if (mounted) {
        setState(() => _error = e.message);
        await _refresh();
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cancel() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cancel this order?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep it')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: kBad, foregroundColor: Colors.white), onPressed: () => Navigator.pop(ctx, true), child: const Text('Cancel order')),
        ],
      ),
    );
    if (yes == true && mounted) await _act(() => _api.cancelTicket(widget.ticketId));
  }

  // "I have collected it": the server stores the last status, so the card stays gone after a restart.
  Future<void> _collected() async {
    setState(() { _busy = true; _error = null; });
    try {
      await _api.markCollected(widget.ticketId);
      await _refresh();
    } on ApiException catch (e) {
      if (mounted) {
        setState(() => _error = e.message);
        await _refresh();
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  static const _statusText = {
    'open': 'Saved. Go to the counter and show your code.',
    'at_counter': 'The cashier has your order. Wait for them to confirm it.',
    'awaiting_payment': 'Confirmed. Pay cash, or wait for a payment request.',
    'paid': 'Paid. Your order is with the kitchen.',
    'cancelled': 'This order was cancelled.',
    'expired': 'This order expired. Orders not paid within 30 minutes are closed.',
  };

  @override
  Widget build(BuildContext context) {
    final t = _t;
    return Scaffold(
      appBar: AppBar(title: const Text('Your order')),
      body: t == null
          ? Center(child: _error == null ? const CircularProgressIndicator() : Padding(padding: const EdgeInsets.all(24), child: Text(_error!)))
          : ListView(padding: const EdgeInsets.all(16), children: _content(t)),
    );
  }

  List<Widget> _content(Json t) {
    final status = t['status'] as String;
    final items = (t['items'] as List).cast<Json>();
    final p = t['pricing'] as Json?;
    final upi = t['upi'] as Json?;
    final bill = t['bill'] as Json?;
    final live = _live.contains(status);
    final tt = Theme.of(context).textTheme;
    return [
      Row(children: [Expanded(child: Text(t['outletName'] as String, style: tt.titleLarge)), const SimBadge()]),
      const SizedBox(height: 8),
      Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: kRaised, borderRadius: BorderRadius.circular(kRControl)),
        child: Text(_statusText[status] ?? status, style: tt.bodyMedium?.copyWith(fontWeight: FontWeight.w500)),
      ),
      if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error))),
      if (status == 'paid') ...[
        const SizedBox(height: 16),
        OrderStatusCard(ticket: t, large: true),
        if (t['orderStatus'] == 'ready')
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: FilledButton(onPressed: _busy ? null : _collected, child: const Text('I have collected it')),
          ),
      ],
      if (status == 'awaiting_payment' && upi != null && upi['status'] == 'pending') ...[
        const SizedBox(height: 16),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Payment request: ${rs(upi['amount'] as num)}', style: tt.titleMedium),
              const SizedBox(height: 4),
              Text('Simulated UPI. No real money moves.', style: tt.bodyMedium?.copyWith(color: kText2)),
              const SizedBox(height: 8),
              Row(children: [
                FilledButton(onPressed: _busy ? null : () => _act(() => _api.payTicket(widget.ticketId)), child: const Text('Pay')),
                const SizedBox(width: 8),
                OutlinedButton(onPressed: _busy ? null : () => _act(() => _api.declineUpi(widget.ticketId)), child: const Text('Decline')),
              ]),
            ]),
          ),
        ),
      ],
      if (status == 'awaiting_payment' && upi != null && upi['status'] == 'declined')
        const Padding(padding: EdgeInsets.only(top: 8), child: Text('You declined the request. Ask the cashier to take cash.')),
      const SizedBox(height: 16),
      Text('Items', style: tt.titleMedium),
      for (final i in items)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 2),
          child: Row(children: [Expanded(child: Text('${i['name']} × ${i['qty']}')), Text(rs((i['amount'] ?? i['price']) as num), style: numStyle())]),
        ),
      if (p != null) ...[
        const Divider(),
        _line('Subtotal', rs(p['subtotal'] as num)),
        if (((p['discount'] as num?) ?? 0) > 0) _line('Combo discount', '-${rs(p['discount'] as num)}'),
        // Set by cafe staff at the counter: a free birthday item and/or a capped percentage discount.
        if (p['comp'] != null) _line('Complimentary: ${(p['comp'] as Map)['name']}', '-${rs(p['compValue'] as num)}'),
        if (((p['cashierDiscount'] as num?) ?? 0) > 0) _line('Cafe discount ${p['cashierPercent']}%', '-${rs(p['cashierDiscount'] as num)}'),
        for (final n in ((p['notes'] as List?) ?? const []).cast<String>()) Padding(padding: const EdgeInsets.only(top: 2), child: Text(n, style: tt.bodySmall?.copyWith(color: kGrey))),
        _line('${p['taxLabel'] ?? 'Tax'}', rs(p['tax'] as num)),
        _line('Total', rs(p['total'] as num), bold: true),
      ],
      if (status == 'paid' && bill != null) ...[
        const SizedBox(height: 8),
        Text('Bill ${bill['billNo']}. Paid by ${(bill['payment'] as Json?)?['method'] ?? 'cash'} (simulated).', style: tt.bodySmall?.copyWith(color: kGrey)),
      ],
      if (status == 'open') ...[
        const SizedBox(height: 16),
        if (_code == null)
          FilledButton(onPressed: _busy ? null : _showCode, child: const Text('Show my counter code'))
        else
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(children: [
                Text('Registration number', style: tt.bodySmall),
                Text(_regNo ?? '', style: monoStyle(size: 14, weight: FontWeight.w500)),
                const SizedBox(height: 8),
                Text(_code!, style: monoStyle(size: 36, weight: FontWeight.w500, letterSpacing: 4)),
                const SizedBox(height: 8),
                QrImageView(data: '${_regNo ?? ''}|$_code', size: 160),
                const SizedBox(height: 8),
                const Text('Works once, for 2 minutes. Tap again for a new code.'),
                TextButton(onPressed: _busy ? null : _showCode, child: const Text('New code')),
              ]),
            ),
          ),
      ],
      if (live) ...[
        const SizedBox(height: 8),
        OutlinedButton(
          style: OutlinedButton.styleFrom(foregroundColor: kBad, side: BorderSide(color: kBad.withValues(alpha: 0.4))),
          onPressed: _busy ? null : _cancel,
          child: const Text('Cancel order'),
        ),
      ],
    ];
  }

  Widget _line(String label, String value, {bool bold = false}) {
    final style = numStyle(size: bold ? 18 : 14, weight: bold ? FontWeight.w500 : FontWeight.w400);
    return Padding(padding: EdgeInsets.symmetric(vertical: bold ? 4 : 2), child: Row(children: [Expanded(child: Text(label, style: style.copyWith(fontFeatures: const []))), Text(value, style: style)]));
  }
}

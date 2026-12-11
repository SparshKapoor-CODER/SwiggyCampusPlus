// Order tab: pick outlet and budget, get combos with reasons, "Not for me", "Show cheaper", "Order at counter".
// Prices are never computed here: they come from the server for every student alike.
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:provider/provider.dart';
import 'api.dart';
import 'common.dart';
import 'menu_screen.dart';
import 'session.dart';
import 'ticket_screen.dart';

class OrderScreen extends StatefulWidget {
  const OrderScreen({super.key});
  @override
  State<OrderScreen> createState() => _OrderScreenState();
}

class _OrderScreenState extends State<OrderScreen> {
  List<Json> _outlets = [];
  String? _outletId;
  double _budget = 100;
  List<Json> _combos = [];
  bool _noConsent = false;
  bool _asked = false;
  bool _busy = false;
  String? _error;
  Json? _active; // an unfinished ticket, if there is one
  Json? _paid; // today's paid order that is still being prepared (or ready), for the status card
  final Set<String> _dismissed = {}; // "Got it" on a ready order, saved on the phone so it stays hidden after a restart
  static const _store = FlutterSecureStorage();
  Timer? _timer;

  ApiClient get _api => context.read<Session>().api;

  @override
  void initState() {
    super.initState();
    _init();
    // Same 3-second polling as the ticket screen; only while something is live or being prepared.
    _timer = Timer.periodic(const Duration(seconds: 3), (_) {
      final waiting = _active != null || (_paid != null && _paid!['orderStatus'] != 'ready');
      if (waiting && !_busy) _loadActive();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  static bool _today(dynamic iso) {
    final d = DateTime.tryParse('${iso ?? ''}')?.toLocal();
    final n = DateTime.now();
    return d != null && d.year == n.year && d.month == n.month && d.day == n.day;
  }

  Future<void> _init() async {
    try {
      final saved = await _store.read(key: 'dismissed_orders');
      if (saved != null && saved.isNotEmpty) _dismissed.addAll(saved.split(','));
      final outlets = await _api.outlets();
      final p = await _api.profile();
      if (!mounted) return;
      final primary = p['primaryOutlet'] as String?;
      final b = (p['budget'] as Map?)?['max'];
      setState(() {
        _outlets = outlets;
        _outletId = outlets.any((o) => o['id'] == primary) ? primary : (outlets.isNotEmpty ? outlets.first['id'] as String : null);
        if (b is num) _budget = ((b / 10).round() * 10).toDouble().clamp(20.0, 300.0).toDouble();
      });
      await _loadActive();
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _loadActive() async {
    try {
      final list = await _api.tickets();
      final live = list.where((t) => const ['open', 'at_counter', 'awaiting_payment'].contains(t['status'])).toList();
      // The list is newest first. The status comes from the ticket's orderStatus, set by the server.
      final paid = list.where((t) => t['status'] == 'paid' && const ['new', 'preparing', 'ready'].contains(t['orderStatus']) && _today(t['createdAt']) && !_dismissed.contains(t['id'])).toList();
      if (mounted) {
        setState(() {
          _active = live.isEmpty ? null : live.first;
          _paid = paid.isEmpty ? null : paid.first;
        });
      }
    } on ApiException catch (_) {/* the banner is optional */}
  }

  String _outletName(String? id) => _outlets.firstWhere((o) => o['id'] == id, orElse: () => {'name': id ?? ''})['name'] as String;

  Future<void> _suggest({bool cheaper = false}) async {
    if (_outletId == null) return;
    setState(() { _busy = true; _error = null; });
    try {
      final r = await _api.combos(outletId: _outletId!, budget: _budget, cheaper: cheaper);
      if (!mounted) return;
      setState(() {
        _asked = true;
        _noConsent = r['noConsent'] == true;
        _combos = ((r['combos'] as List?) ?? const []).cast<Json>();
        final used = r['budget'];
        if (used is num) _budget = used.toDouble().clamp(20.0, 300.0).toDouble();
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _notForMe(Json combo) async {
    final items = (combo['items'] as List).cast<Json>();
    final name = await showDialog<String>(
      context: context,
      builder: (ctx) => SimpleDialog(
        title: const Text('Hide which item?'),
        children: [for (final i in items) SimpleDialogOption(onPressed: () => Navigator.pop(ctx, i['name'] as String), child: Text(i['name'] as String))],
      ),
    );
    if (name == null || !mounted) return;
    try {
      await _api.notForMe(name);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
      return;
    }
    await _suggest();
  }

  Future<void> _order(Json combo) async {
    setState(() { _busy = true; _error = null; });
    try {
      final items = (combo['items'] as List).cast<Json>().map((i) => {'itemId': i['itemId'], 'qty': i['qty']}).toList();
      final t = await _api.createTicket(_outletId!, items);
      if (!mounted) return;
      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => TicketScreen(ticketId: t['id'] as String)));
      if (mounted) await _loadActive();
    } on ApiException catch (e) {
      if (mounted) {
        setState(() => _error = e.message);
        await _loadActive();
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _dismiss(String id) async {
    setState(() { _dismissed.add(id); _paid = null; });
    final keep = _dismissed.toList();
    await _store.write(key: 'dismissed_orders', value: keep.sublist(keep.length > 30 ? keep.length - 30 : 0).join(','));
  }

  Future<void> _openPaid() async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => TicketScreen(ticketId: _paid!['id'] as String)));
    if (mounted) await _loadActive();
  }

  Future<void> _openMenu() async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => MenuScreen(outletId: _outletId!, outletName: _outletName(_outletId))));
    if (mounted) await _loadActive();
  }

  Future<void> _openActive() async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => TicketScreen(ticketId: _active!['id'] as String)));
    if (mounted) await _loadActive();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_paid != null)
          OrderStatusCard(
            ticket: _paid!,
            onOpen: _openPaid,
            onDismiss: _paid!['orderStatus'] == 'ready'
                ? () => _dismiss(_paid!['id'] as String)
                : null,
          ),
        if (_active != null)
          Card(
            color: kTint,
            elevation: 0,
            child: ListTile(
              title: const Text('You have an order waiting'),
              subtitle: Text('${_active!['outletName']}, ${rs((_active!['pricing']?['total'] ?? 0) as num)}'),
              trailing: FilledButton(onPressed: _openActive, child: const Text('Open')),
            ),
          ),
        Row(children: [Text('Find a combo', style: t.titleLarge), const SizedBox(width: 8), const SimBadge()]),
        const SizedBox(height: 12),
        if (_outlets.isNotEmpty)
          DropdownButton<String>(
            isExpanded: true,
            value: _outletId,
            items: [for (final o in _outlets) DropdownMenuItem(value: o['id'] as String, child: Text(o['name'] as String))],
            onChanged: _busy ? null : (v) => setState(() { _outletId = v; _combos = []; _asked = false; }),
          ),
        const SizedBox(height: 8),
        Text('Budget: ${rs(_budget)}', style: t.titleMedium),
        Slider(value: _budget, min: 20, max: 300, divisions: 28, label: rs(_budget), onChanged: _busy ? null : (v) => setState(() => _budget = v)),
        FilledButton(onPressed: _busy || _outletId == null ? null : () => _suggest(), child: const Text('Suggest combos for me')),
        OutlinedButton.icon(onPressed: _busy || _outletId == null ? null : _openMenu, icon: const Icon(Icons.menu_book_outlined), label: const Text('Browse full menu')),
        if (_busy) const Padding(padding: EdgeInsets.only(top: 12), child: LinearProgressIndicator()),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error))),
        const SizedBox(height: 12),
        if (_noConsent) const Text('Personalised suggestions are switched off for your account, so there are no combos to show.'),
        if (_asked && !_noConsent && _combos.isEmpty && !_busy) const Text('No combos fit that budget at this outlet right now. Try a higher budget.'),
        for (final c in _combos)
          _ComboCard(combo: c, busy: _busy, onOrder: () => _order(c), onNotForMe: () => _notForMe(c)),
        if (_combos.isNotEmpty) OutlinedButton(onPressed: _busy ? null : () => _suggest(cheaper: true), child: const Text('Show cheaper')),
        if (_combos.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: Text('Same item, same price for every student.', style: t.bodySmall?.copyWith(color: kGrey))),
      ],
    );
  }
}

class _ComboCard extends StatelessWidget {
  const _ComboCard({required this.combo, required this.busy, required this.onOrder, required this.onNotForMe});
  final Json combo;
  final bool busy;
  final VoidCallback onOrder;
  final VoidCallback onNotForMe;

  @override
  Widget build(BuildContext context) {
    final items = (combo['items'] as List).cast<Json>();
    final reasons = ((combo['reasons'] as List?) ?? const []).cast<String>();
    final savings = (combo['savings'] as num?) ?? 0;
    return Card(
      elevation: 0,
      color: const Color(0xFFFAFAFA),
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final i in items)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(children: [
                  Expanded(child: Text('${i['name']} × ${i['qty']}')),
                  Text(rs(i['price'] as num)),
                ]),
              ),
            const Divider(),
            Row(children: [
              Text('Total ${rs(combo['total'] as num)}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
              const Spacer(),
              if (savings > 0) Chip(label: Text('Saves ${rs(savings)}'), backgroundColor: kTint, side: BorderSide.none, visualDensity: VisualDensity.compact),
            ]),
            if (reasons.isNotEmpty)
              ExpansionTile(
                tilePadding: EdgeInsets.zero,
                title: const Text('Why this?'),
                children: [for (final r in reasons) Align(alignment: Alignment.centerLeft, child: Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('• $r')))],
              ),
            Row(children: [
              TextButton(onPressed: busy ? null : onNotForMe, child: const Text('Not for me')),
              const Spacer(),
              FilledButton(onPressed: busy ? null : onOrder, child: const Text('Order at counter')),
            ]),
          ],
        ),
      ),
    );
  }
}
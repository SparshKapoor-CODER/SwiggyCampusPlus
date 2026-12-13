// "My orders": the student's own tickets and paid orders from the server, newest first (the server returns the last 20).
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'api.dart';
import 'common.dart';
import 'session.dart';
import 'ticket_screen.dart';

class OrdersScreen extends StatefulWidget {
  const OrdersScreen({super.key});
  @override
  State<OrdersScreen> createState() => _OrdersScreenState();
}

class _OrdersScreenState extends State<OrdersScreen> {
  List<Json> _tickets = [];
  String? _error;
  bool _loading = true;

  static const _statusLabel = {
    'paid': 'Paid',
    'cancelled': 'Cancelled',
    'expired': 'Expired',
    'open': 'Saved',
    'at_counter': 'At the counter',
    'awaiting_payment': 'Awaiting payment',
  };
  static const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final list = await context.read<Session>().api.tickets();
      if (mounted) setState(() => _tickets = list);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  static String _when(dynamic iso) {
    final d = DateTime.tryParse('${iso ?? ''}')?.toLocal();
    if (d == null) return '';
    final h = d.hour % 12 == 0 ? 12 : d.hour % 12;
    return '${d.day} ${_months[d.month - 1]}, $h:${d.minute.toString().padLeft(2, '0')} ${d.hour < 12 ? 'am' : 'pm'}';
  }

  Future<void> _open(Json t) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => TicketScreen(ticketId: t['id'] as String)));
    if (mounted) await _load();
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_loading && _tickets.isEmpty) const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())),
          if (_error != null) ...[
            Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
            TextButton(onPressed: _load, child: const Text('Try again')),
          ],
          if (!_loading && _error == null && _tickets.isEmpty) ...[
            Text('No orders yet', style: Theme.of(context).textTheme.bodyLarge),
            const SizedBox(height: 4),
            Text('Orders removed with "Delete my order history" are not listed', style: Theme.of(context).textTheme.bodySmall),
          ],
          for (final t in _tickets) _tile(t),
        ],
      ),
    );
  }

  Widget _tile(Json t) {
    final tt = Theme.of(context).textTheme;
    final items = ((t['items'] as List?) ?? const []).cast<Json>();
    final status = t['status'] as String;
    final total = (t['pricing'] as Map?)?['total'];
    final paid = status == 'paid';
    final kitchen = paid ? kStatusWords[t['orderStatus']] : null;
    final tone = paid ? kOk : (status == 'cancelled' || status == 'expired' ? kGrey : kWarn);
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => _open(t),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(child: Text('${t['outletName']}', style: tt.titleSmall)),
              if (total is num) Text(rs(total), style: numStyle(size: 16, weight: FontWeight.w500)),
            ]),
            const SizedBox(height: 4),
            Wrap(crossAxisAlignment: WrapCrossAlignment.center, spacing: 8, children: [
              StatusLabel(_statusLabel[status] ?? status, tone),
              Text(_when(t['createdAt']), style: tt.bodySmall),
            ]),
            if (items.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(items.map((i) => '${i['name']} × ${i['qty']}').join(', '), style: tt.bodyMedium?.copyWith(color: kText2)),
            ],
            if (paid && t['token'] != null) ...[
              const SizedBox(height: 8),
              Row(children: [
                Text('Token', style: tt.bodySmall),
                const SizedBox(width: 8),
                Text('${t['token']}', style: monoStyle(size: 14, weight: FontWeight.w500)),
                if (kitchen != null) Text('  ·  $kitchen', style: tt.bodyMedium?.copyWith(color: kText2)),
              ]),
            ],
          ]),
        ),
      ),
    );
  }
}

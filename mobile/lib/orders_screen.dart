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
          Row(children: [Text('My orders', style: Theme.of(context).textTheme.titleLarge), const SizedBox(width: 8), const SimBadge()]),
          const SizedBox(height: 8),
          if (_loading && _tickets.isEmpty) const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())),
          if (_error != null) ...[
            Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
            TextButton(onPressed: _load, child: const Text('Try again')),
          ],
          if (!_loading && _error == null && _tickets.isEmpty) const Text('No orders yet. Orders you remove with "Delete my order history" are not listed.'),
          for (final t in _tickets) _tile(t),
        ],
      ),
    );
  }

  Widget _tile(Json t) {
    final items = ((t['items'] as List?) ?? const []).cast<Json>();
    final status = t['status'] as String;
    final total = (t['pricing'] as Map?)?['total'];
    final paid = status == 'paid';
    final kitchen = paid ? kStatusWords[t['orderStatus']] : null;
    return Card(
      elevation: 0,
      color: const Color(0xFFFAFAFA),
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        onTap: () => _open(t),
        title: Text('${t['outletName']}  ·  ${_statusLabel[status] ?? status}'),
        subtitle: Text([
          _when(t['createdAt']),
          items.map((i) => '${i['name']} × ${i['qty']}').join(', '),
          if (paid && t['token'] != null) 'Token ${t['token']}${kitchen != null ? ', $kitchen' : ''}',
        ].where((x) => x.isNotEmpty).join('\n')),
        isThreeLine: true,
        trailing: total is num ? Text(rs(total), style: const TextStyle(fontWeight: FontWeight.w700)) : null,
      ),
    );
  }
}

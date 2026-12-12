// Full menu of one outlet, for trying something new. Add single items and send them to the counter as a ticket.
// Prices shown come from the server menu; the server prices the ticket again, so the real total is set there.
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'api.dart';
import 'common.dart';
import 'session.dart';
import 'ticket_screen.dart';

class MenuScreen extends StatefulWidget {
  const MenuScreen({super.key, required this.outletId, required this.outletName});
  final String outletId;
  final String outletName;
  @override
  State<MenuScreen> createState() => _MenuScreenState();
}

class _MenuScreenState extends State<MenuScreen> {
  static const _maxQty = 10;
  List<Json> _items = [];
  final Map<String, int> _cart = {}; // item id -> quantity
  String? _diet; // the student's declared diet
  bool _onlyMyDiet = true;
  bool _loading = true;
  bool _busy = false;
  String? _error;

  ApiClient get _api => context.read<Session>().api;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final api = _api;
      final items = await api.menu(widget.outletId);
      String? diet;
      try { diet = (await api.profile())['diet'] as String?; } on ApiException catch (_) {/* the filter is optional */}
      if (mounted) setState(() { _items = items; _diet = diet; });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  bool _fitsDiet(Json i) {
    final d = i['diet'];
    if (_diet == null || d == null || _diet == 'non-veg') return true;
    if (d == 'veg') return true;
    return d == 'eggetarian' && _diet == 'eggetarian';
  }

  Json? _byId(String id) {
    for (final i in _items) { if (i['id'] == id) return i; }
    return null;
  }

  int get _count => _cart.values.fold(0, (a, b) => a + b);
  num get _sum => _cart.entries.fold<num>(0, (a, e) => a + ((_byId(e.key)?['price'] as num?) ?? 0) * e.value);

  void _change(String id, int delta) {
    setState(() {
      final q = ((_cart[id] ?? 0) + delta).clamp(0, _maxQty);
      if (q == 0) { _cart.remove(id); } else { _cart[id] = q; }
    });
  }

  Future<void> _order() async {
    setState(() { _busy = true; _error = null; });
    try {
      final items = [for (final e in _cart.entries) {'itemId': e.key, 'qty': e.value}];
      final t = await _api.createTicket(widget.outletId, items);
      if (!mounted) return;
      await Navigator.of(context).pushReplacement(MaterialPageRoute(builder: (_) => TicketScreen(ticketId: t['id'] as String)));
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  static Color _dietColor(dynamic d) => d == 'veg' ? const Color(0xFF2E7D32) : (d == 'eggetarian' ? const Color(0xFFF9A825) : const Color(0xFFC62828));

  @override
  Widget build(BuildContext context) {
    final shown = _items.where((i) => !_onlyMyDiet || _fitsDiet(i)).toList();
    final byCat = <String, List<Json>>{};
    for (final i in shown) { byCat.putIfAbsent('${i['category'] ?? 'Other'}', () => []).add(i); }
    final tt = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: Text(widget.outletName)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Row(children: [Text('Full menu', style: tt.titleLarge), const SizedBox(width: 8), const SimBadge()]),
          if (_diet != null)
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: Text('Only show items that fit my diet ($_diet)'),
              value: _onlyMyDiet,
              onChanged: (v) => setState(() => _onlyMyDiet = v),
            ),
          if (_loading) const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())),
          if (_error != null) ...[
            Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
            if (_items.isEmpty) TextButton(onPressed: _load, child: const Text('Try again')),
          ],
          if (!_loading && _error == null && shown.isEmpty) const Text('Nothing to show for this outlet.'),
          for (final e in byCat.entries) ...[
            Padding(padding: const EdgeInsets.only(top: 12, bottom: 4), child: Text(e.key, style: tt.titleMedium?.copyWith(color: kOrange, fontWeight: FontWeight.w700))),
            for (final i in e.value) _tile(i),
          ],
          const SizedBox(height: 8),
          Text('Menu prices are the same for every student. Cafe staff may add a discount or a free birthday item. The final total is set at the counter.', style: tt.bodySmall?.copyWith(color: kGrey)),
          const SizedBox(height: 80),
        ],
      ),
      bottomNavigationBar: _count == 0
          ? null
          : SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Row(children: [
                  Expanded(child: Text('$_count item${_count == 1 ? '' : 's'}  ·  ${rs(_sum)} (before tax)', style: const TextStyle(fontWeight: FontWeight.w700))),
                  FilledButton(onPressed: _busy ? null : _order, child: const Text('Order at counter')),
                ]),
              ),
            ),
    );
  }

  Widget _tile(Json i) {
    final id = i['id'] as String;
    final q = _cart[id] ?? 0;
    final ok = i['available'] != false;
    final grey = ok ? null : kGrey;
    return Card(
      elevation: 0,
      color: const Color(0xFFFAFAFA),
      margin: const EdgeInsets.only(bottom: 6),
      child: ListTile(
        leading: Icon(Icons.circle, size: 14, color: _dietColor(i['diet'])),
        title: Text('${i['name']}', style: TextStyle(color: grey)),
        subtitle: Text(ok ? rs(i['price'] as num) : '${rs(i['price'] as num)}  ·  Not available now', style: TextStyle(color: grey)),
        trailing: !ok
            ? null
            : q == 0
                ? OutlinedButton(onPressed: _busy ? null : () => _change(id, 1), child: const Text('Add'))
                : Row(mainAxisSize: MainAxisSize.min, children: [
                    IconButton(icon: const Icon(Icons.remove_circle_outline), onPressed: _busy ? null : () => _change(id, -1)),
                    Text('$q', style: const TextStyle(fontWeight: FontWeight.w700)),
                    IconButton(icon: const Icon(Icons.add_circle_outline), onPressed: _busy || q >= _maxQty ? null : () => _change(id, 1)),
                  ]),
      ),
    );
  }
}

// Full menu of one outlet, for trying something new. Add single items and send them to the counter as a ticket.
// Prices shown come from the server menu; the server prices the ticket again, so the real total is set there.
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'api.dart';
import 'common.dart';
import 'search.dart';
import 'session.dart';
import 'ticket_screen.dart';

class MenuScreen extends StatefulWidget {
  const MenuScreen({super.key, required this.outletId, required this.outletName, this.initialQuery = ''});
  final String outletId;
  final String outletName;
  final String initialQuery; // set when a dish was tapped in the home search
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
  late final _search = TextEditingController(text: widget.initialQuery);
  late String _logged = widget.initialQuery; // the home screen has already logged this

  ApiClient get _api => context.read<Session>().api;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _log() {
    final q = _search.text.trim();
    if (q.isEmpty || q == _logged) return;
    _logged = q;
    _api.logSearch(q);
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
    if (delta > 0) _log();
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

  static Color _dietColor(dynamic d) => d == 'veg' ? kOk : (d == 'eggetarian' ? kWarn : kBad);

  @override
  Widget build(BuildContext context) {
    final fits = _items.where((i) => !_onlyMyDiet || _fitsDiet(i)).toList();
    final shown = matching<Json>(fits, _search.text, (i) => '${i['name']} ${i['category'] ?? ''}');
    final byCat = <String, List<Json>>{};
    for (final i in shown) { byCat.putIfAbsent('${i['category'] ?? 'Other'}', () => []).add(i); }
    final tt = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: Text(widget.outletName), actions: const [SimBadge(), SizedBox(width: 16)]),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          SearchBox(controller: _search, hint: 'Search this menu', onChanged: (_) => setState(() {}), onSubmitted: (_) => _log()),
          const SizedBox(height: 8),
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
          if (!_loading && _error == null && shown.isEmpty) Text(_search.text.trim().isEmpty ? 'Nothing to show for this outlet.' : 'No item matches that search.'),
          for (final e in byCat.entries) ...[
            Padding(padding: const EdgeInsets.only(top: 24, bottom: 8), child: Text(e.key, style: tt.titleSmall?.copyWith(color: kGrey))),
            for (final i in e.value) _tile(i),
          ],
          const SizedBox(height: 8),
          Text('Menu prices are the same for every student. Cafe staff may add a discount or a free birthday item. The final total is set at the counter.', style: tt.bodySmall?.copyWith(color: kGrey)),
          const SizedBox(height: 80),
        ],
      ),
      bottomNavigationBar: _count == 0
          ? null
          : DecoratedBox(
              decoration: const BoxDecoration(color: kCard, border: Border(top: BorderSide(color: kLine))),
              child: SafeArea(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Row(children: [
                    Expanded(child: Text('$_count item${_count == 1 ? '' : 's'}  ·  ${rs(_sum)} before tax', style: numStyle(size: 14, weight: FontWeight.w500))),
                    FilledButton(onPressed: _busy ? null : _order, child: const Text('Order at counter')),
                  ]),
                ),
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
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: Icon(Icons.circle, size: 14, color: _dietColor(i['diet'])),
        title: Text('${i['name']}', style: TextStyle(color: grey)),
        subtitle: Text(ok ? rs(i['price'] as num) : '${rs(i['price'] as num)}  ·  Not available now', style: numStyle(color: grey)),
        trailing: !ok
            ? null
            : q == 0
                ? OutlinedButton(onPressed: _busy ? null : () => _change(id, 1), child: const Text('Add'))
                : Row(mainAxisSize: MainAxisSize.min, children: [
                    IconButton.outlined(visualDensity: VisualDensity.compact, tooltip: 'One less', icon: const Icon(Icons.remove), onPressed: _busy ? null : () => _change(id, -1)),
                    SizedBox(width: 32, child: Text('$q', textAlign: TextAlign.center, style: numStyle(size: 16, weight: FontWeight.w500))),
                    IconButton.outlined(visualDensity: VisualDensity.compact, tooltip: 'One more', icon: const Icon(Icons.add), onPressed: _busy || q >= _maxQty ? null : () => _change(id, 1)),
                  ]),
      ),
    );
  }
}

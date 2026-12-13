// "My data": the student's own Data Centre. Everything shown here can be changed or switched off by the student.
// The server validates every change; this screen only sends what the student chose and reloads.
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'api.dart';
import 'common.dart';
import 'session.dart';

class DataScreen extends StatefulWidget {
  const DataScreen({super.key});
  @override
  State<DataScreen> createState() => _DataScreenState();
}

class _DataScreenState extends State<DataScreen> {
  Json? _data;
  Json? _profile;
  String? _error;
  bool _loading = true;
  bool _busy = false;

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
      final d = await api.dataCentre();
      final p = await api.profile();
      if (mounted) setState(() { _data = d; _profile = p; });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  // Run one change, then reload the whole screen from the server.
  Future<void> _act(Future<dynamic> Function() job) async {
    setState(() => _busy = true);
    try {
      await job();
      await _load();
    } on ApiException catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.message)));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  static String _fmt(dynamic v) {
    if (v == null) return 'Not set';
    if (v is List) return v.isEmpty ? 'None' : v.join(', ');
    if (v is Map) {
      if (v.containsKey('orders')) return '${v['orders']} orders';
      if (v.containsKey('min')) return '${rs(v['min'] as num)} to ${rs(v['max'] as num)}';
    }
    return '$v';
  }

  // ---------- edits ----------
  Future<void> _editDiet() async {
    final cur = _profile?['diet'];
    final v = await showDialog<String>(
      context: context,
      builder: (ctx) => SimpleDialog(
        title: const Text('Your diet'),
        children: [
          for (final d in const ['veg', 'eggetarian', 'non-veg'])
            SimpleDialogOption(
              onPressed: () => Navigator.pop(ctx, d),
              child: Row(children: [Icon(d == cur ? Icons.radio_button_checked : Icons.radio_button_off, size: 20), const SizedBox(width: 8), Text(d)]),
            ),
        ],
      ),
    );
    if (v == null || v == cur) return;
    await _act(() => _api.updateProfile({'diet': v}));
  }

  Future<void> _editBudget() async {
    final b = _profile?['budget'] as Map?;
    var lo = ((b?['min'] as num?) ?? 40).toDouble().clamp(10.0, 300.0).toDouble();
    var hi = ((b?['max'] as num?) ?? 120).toDouble().clamp(10.0, 300.0).toDouble();
    if (lo > hi) lo = hi;
    final v = await showDialog<RangeValues>(
      context: context,
      builder: (ctx) {
        var r = RangeValues(lo, hi);
        return StatefulBuilder(
          builder: (ctx, setD) => AlertDialog(
            title: const Text('Your budget band'),
            content: Column(mainAxisSize: MainAxisSize.min, children: [
              Text('${rs(r.start)} to ${rs(r.end)}'),
              RangeSlider(values: r, min: 10, max: 300, divisions: 29, labels: RangeLabels(rs(r.start), rs(r.end)), onChanged: (x) => setD(() => r = x)),
            ]),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
              FilledButton(onPressed: () => Navigator.pop(ctx, r), child: const Text('Save')),
            ],
          ),
        );
      },
    );
    if (v == null) return;
    await _act(() => _api.updateProfile({'budget': {'min': v.start.round(), 'max': v.end.round()}}));
  }

  Future<void> _editBirthday() async {
    final choice = await showDialog<String>(
      context: context,
      builder: (ctx) => SimpleDialog(
        title: const Text('Birthday'),
        children: [
          SimpleDialogOption(onPressed: () => Navigator.pop(ctx, 'pick'), child: const Text('Pick a date')),
          if (_profile?['birthday'] != null) SimpleDialogOption(onPressed: () => Navigator.pop(ctx, 'clear'), child: const Text('Remove my birthday')),
        ],
      ),
    );
    if (choice == null || !mounted) return;
    if (choice == 'clear') {
      await _act(() => _api.updateProfile({'birthday': null}));
      return;
    }
    final cur = DateTime.tryParse('${_profile?['birthday'] ?? ''}');
    final d = await showDatePicker(context: context, initialDate: cur ?? DateTime(2005, 1, 1), firstDate: DateTime(1980), lastDate: DateTime.now());
    if (d == null) return;
    final s = '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
    await _act(() => _api.updateProfile({'birthday': s}));
  }

  Future<void> _editNotForMe() async {
    final names = ((_profile?['dontShow'] as List?) ?? const []).cast<String>();
    if (names.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('You have not hidden anything.')));
      return;
    }
    final name = await showDialog<String>(
      context: context,
      builder: (ctx) => SimpleDialog(
        title: const Text('Tap an item to show it again'),
        children: [for (final n in names) SimpleDialogOption(onPressed: () => Navigator.pop(ctx, n), child: Row(children: [Expanded(child: Text(n)), const Icon(Icons.close, size: 20)]))],
      ),
    );
    if (name == null) return;
    await _act(() => _api.removeNotForMe(name));
  }

  Future<void> _deleteHistory() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete my order history?'),
        content: const Text('Your past orders are unlinked from your account and will no longer appear in My orders or help rank combos. The outlet keeps its sales numbers without your name. An order that is still open is kept.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep it')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: kBad, foregroundColor: Colors.white), onPressed: () => Navigator.pop(ctx, true), child: const Text('Delete')),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    await _act(() async {
      final r = await _api.deleteHistory();
      final n = ((r['deleted'] as Map?)?['orders'] ?? 0);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('History deleted ($n orders unlinked).')));
    });
  }

  VoidCallback? _tapFor(String key) {
    if (_busy) return null;
    switch (key) {
      case 'diet': return _editDiet;
      case 'budget': return _editBudget;
      case 'birthday': return _editBirthday;
      case 'notForMe': return _editNotForMe;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final rows = ((_data?['rows'] as List?) ?? const []).cast<Json>();
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_loading && _data == null) const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())),
          if (_error != null) ...[
            Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
            TextButton(onPressed: _load, child: const Text('Try again')),
          ],
          if (_data != null) ...[
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: kRaised, borderRadius: BorderRadius.circular(kRControl)),
              child: Text(_data!['banner'] as String, style: Theme.of(context).textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w500)),
            ),
            const SizedBox(height: 16),
            if (_busy) const Padding(padding: EdgeInsets.only(bottom: 8), child: LinearProgressIndicator()),
            Card(
              clipBehavior: Clip.antiAlias,
              child: Column(children: [
                for (var i = 0; i < rows.length; i++) ...[
                  if (i > 0) const Divider(height: 1),
                  _row(rows[i]),
                ],
              ]),
            ),
            const SizedBox(height: 16),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(foregroundColor: kBad, side: BorderSide(color: kBad.withValues(alpha: 0.4))),
              onPressed: _busy ? null : _deleteHistory,
              icon: const Icon(Icons.delete_outline),
              label: const Text('Delete my order history'),
            ),
          ],
        ],
      ),
    );
  }

  Widget _row(Json r) {
    final key = r['key'] as String;
    final consentKey = r['consent'] as String?;
    final tap = _tapFor(key);
    Widget? trailing;
    if (consentKey != null) {
      trailing = Switch(value: r['on'] == true, onChanged: _busy ? null : (v) => _act(() => _api.updateConsent({consentKey: v})));
    } else if (tap != null) {
      trailing = const Icon(Icons.edit_outlined);
    }
    final tt = Theme.of(context).textTheme;
    return ListTile(
      onTap: tap,
      title: Text(r['label'] as String),
      subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const SizedBox(height: 2),
        Text(_fmt(r['value']), style: tt.bodyMedium?.copyWith(color: kCharcoal)),
        const SizedBox(height: 2),
        Text('${r['why']}', style: tt.bodySmall),
      ]),
      trailing: trailing,
    );
  }
}

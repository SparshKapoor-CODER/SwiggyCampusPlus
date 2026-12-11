// "My data": the student's own Data Centre from the server (read-only for now).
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
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final d = await context.read<Session>().api.dataCentre();
      if (mounted) setState(() => _data = d);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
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
              decoration: BoxDecoration(color: kTint, borderRadius: BorderRadius.circular(12)),
              child: Text(_data!['banner'] as String, style: const TextStyle(fontWeight: FontWeight.w600)),
            ),
            const SizedBox(height: 12),
            Row(children: [Text('Your data', style: Theme.of(context).textTheme.titleMedium), const SizedBox(width: 8), const SimBadge()]),
            const SizedBox(height: 8),
            for (final r in rows)
              Card(
                elevation: 0,
                color: const Color(0xFFFAFAFA),
                child: ListTile(
                  title: Text(r['label'] as String),
                  subtitle: Text('${_fmt(r['value'])}\n${r['why']}'),
                  isThreeLine: true,
                  trailing: r['on'] == null ? null : Text((r['on'] as bool) ? 'On' : 'Off'),
                ),
              ),
          ],
        ],
      ),
    );
  }
}

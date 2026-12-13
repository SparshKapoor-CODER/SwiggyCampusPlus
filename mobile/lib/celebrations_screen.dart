// Celebrate tab (Party Planner). Tell the planner what you want, or fill in the fields, then review the package with the maths,
// request the booking (deposit is simulated) and follow its status. The cafe confirms: the AI only proposes.
// Prices are never computed here: the server builds the package from the outlet menu and re-checks the total when you book.
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'api.dart';
import 'common.dart';
import 'session.dart';

class CelebrationsScreen extends StatefulWidget {
  const CelebrationsScreen({super.key});
  @override
  State<CelebrationsScreen> createState() => _CelebrationsScreenState();
}

class _CelebrationsScreenState extends State<CelebrationsScreen> {
  static const _diets = ['veg', 'eggetarian', 'non-veg'];
  static const _dietWords = {'veg': 'Veg', 'eggetarian': 'Egg', 'non-veg': 'Non-veg'};
  static const _statusWords = {
    'pending': 'Waiting for the cafe',
    'accepted': 'Accepted by the cafe',
    'declined': 'Declined by the cafe',
    'cancelled': 'Cancelled',
  };
  static const _depositWords = {'paid-simulated': 'paid (simulated)', 'refunded-simulated': 'refunded (simulated)'};
  static const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  final _text = TextEditingController();
  final _budgetCtl = TextEditingController();
  Json _options = {};
  List<Json> _bookings = [];
  Json? _plan; // last reply of /plan: { request, package, assumed }
  // Only what the person touched is sent, so the typed text can fill the rest. Null means "not set".
  String? _outletId;
  String? _occasion;
  int? _guests;
  String? _diet;
  DateTime? _date;
  TimeOfDay? _time;
  bool? _decor;
  bool? _cake;
  bool _busy = false;
  bool _loading = true;
  String? _error;
  Timer? _timer;

  ApiClient get _api => context.read<Session>().api;

  @override
  void initState() {
    super.initState();
    _load();
    _timer = Timer.periodic(const Duration(seconds: 3), (_) {
      if (!_busy && _bookings.any((b) => b['status'] == 'pending')) _loadBookings();
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _text.dispose();
    _budgetCtl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final o = await _api.celebrationOptions();
      final b = await _api.bookings();
      if (mounted) setState(() { _options = o; _bookings = b; });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadBookings() async {
    try {
      final b = await _api.bookings();
      if (mounted) setState(() => _bookings = b);
    } on ApiException catch (_) {/* the list is refreshed again on the next tick */}
  }

  String? get _startsAt {
    final d = _date;
    if (d == null) return null;
    final t = _time ?? const TimeOfDay(hour: 19, minute: 0);
    String p(int n) => n.toString().padLeft(2, '0');
    return '${d.year}-${p(d.month)}-${p(d.day)}T${p(t.hour)}:${p(t.minute)}:00+05:30';
  }

  Json _body() {
    final budget = int.tryParse(_budgetCtl.text.trim());
    return {
      if (_text.text.trim().isNotEmpty) 'text': _text.text.trim(),
      if (_outletId != null) 'outletId': _outletId,
      if (_occasion != null) 'occasion': _occasion,
      if (_guests != null) 'guests': _guests,
      if (budget != null) 'budget': budget,
      if (_diet != null) 'diet': _diet,
      if (_startsAt != null) 'startsAt': _startsAt,
      if (_decor != null) 'decoration': _decor,
      if (_cake != null) 'cake': _cake,
    };
  }

  Future<void> _planIt() async {
    setState(() { _busy = true; _error = null; });
    try {
      final r = await _api.planParty(_body());
      if (mounted) setState(() => _plan = r);
    } on ApiException catch (e) {
      if (mounted) setState(() { _error = e.message; _plan = null; });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _book() async {
    final plan = _plan;
    if (plan == null) return;
    final pkg = plan['package'] as Json;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Request this booking?'),
        content: Text('Deposit ${rs(pkg['deposit'] as num)} is paid now (simulated, no real money). The cafe has to accept. '
            'If it declines, or you cancel while it is waiting, the deposit is refunded (simulated).'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Not now')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: Text('Pay ${rs(pkg['deposit'] as num)}')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() { _busy = true; _error = null; });
    try {
      final body = Json.from(plan['request'] as Map)..['expectedTotal'] = pkg['total']..['confirm'] = true;
      await _api.requestBooking(body);
      final b = await _api.bookings();
      if (mounted) setState(() { _bookings = b; _plan = null; });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cancel(String id) async {
    setState(() { _busy = true; _error = null; });
    try {
      await _api.cancelBooking(id);
      await _loadBookings();
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final d = await showDatePicker(context: context, initialDate: _date ?? now.add(const Duration(days: 2)), firstDate: now, lastDate: now.add(const Duration(days: 30)));
    if (d != null && mounted) setState(() => _date = d);
  }

  Future<void> _pickTime() async {
    final t = await showTimePicker(context: context, initialTime: _time ?? const TimeOfDay(hour: 19, minute: 0));
    if (t != null && mounted) setState(() => _time = t);
  }

  static String _when(dynamic iso) {
    final d = DateTime.tryParse('${iso ?? ''}')?.toLocal();
    if (d == null) return '';
    final h = d.hour % 12 == 0 ? 12 : d.hour % 12;
    return '${d.day} ${_months[d.month - 1]}, $h:${d.minute.toString().padLeft(2, '0')} ${d.hour < 12 ? 'am' : 'pm'}';
  }

  String _occasionLabel(dynamic id) {
    for (final o in ((_options['occasions'] as List?) ?? const []).cast<Json>()) {
      if (o['id'] == id) return '${o['label']}';
    }
    return '$id';
  }

  String _outletLabel(dynamic id) {
    for (final o in ((_options['outlets'] as List?) ?? const []).cast<Json>()) {
      if (o['id'] == id) return '${o['name']}';
    }
    return '$id';
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final occasions = ((_options['occasions'] as List?) ?? const []).cast<Json>();
    final outlets = ((_options['outlets'] as List?) ?? const []).cast<Json>();
    final gMin = ((_options['guests'] as Map?)?['min'] as num?)?.toInt() ?? 4;
    final gMax = ((_options['guests'] as Map?)?['max'] as num?)?.toInt() ?? 15;
    final offers = ((_options['proposedOffers'] as List?) ?? const []).cast<String>();
    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('The planner proposes a package from the real menu. The cafe confirms it.', style: t.bodySmall?.copyWith(color: kGrey)),
          const SizedBox(height: 12),
          if (_loading) const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator())),
          TextField(
            controller: _text,
            minLines: 2,
            maxLines: 4,
            maxLength: 500,
            decoration: const InputDecoration(hintText: 'e.g. Birthday for 10 friends at Bistro, budget Rs 3000, vegetarian, basic decoration, Saturday 7 pm'),
          ),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final o in occasions)
              ChoiceChip(
                label: Text('${o['label']}'),
                selected: _occasion == o['id'],
                onSelected: _busy ? null : (v) => setState(() => _occasion = v ? o['id'] as String : null),
              ),
          ]),
          const SizedBox(height: 8),
          if (outlets.isNotEmpty)
            InputDecorator(
              decoration: const InputDecoration(labelText: 'Outlet', contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 4)),
              child: DropdownButtonHideUnderline(
                child: DropdownButton<String>(
                  isExpanded: true,
                  hint: const Text('The planner picks if empty'),
                  value: _outletId,
                  items: [for (final o in outlets) DropdownMenuItem(value: o['id'] as String, child: Text('${o['name']}'))],
                  onChanged: _busy ? null : (v) => setState(() => _outletId = v),
                ),
              ),
            ),
          const SizedBox(height: 8),
          Row(children: [
            Text('Guests', style: t.titleSmall),
            const Spacer(),
            Text('${_guests ?? 'not set'}', style: numStyle(size: 14, weight: FontWeight.w500)),
          ]),
          Slider(
            value: (_guests ?? 8).toDouble().clamp(gMin.toDouble(), gMax.toDouble()).toDouble(),
            min: gMin.toDouble(),
            max: gMax.toDouble(),
            divisions: gMax - gMin,
            label: '${_guests ?? 8}',
            onChanged: _busy ? null : (v) => setState(() => _guests = v.round()),
          ),
          Row(children: [
            Expanded(
              child: TextField(
                controller: _budgetCtl,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Budget in ₹ (optional)', isDense: true),
              ),
            ),
          ]),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final d in _diets)
              ChoiceChip(label: Text(_dietWords[d]!), selected: _diet == d, onSelected: _busy ? null : (v) => setState(() => _diet = v ? d : null)),
          ]),
          Row(children: [
            Expanded(child: OutlinedButton.icon(onPressed: _busy ? null : _pickDate, icon: const Icon(Icons.event), label: Text(_date == null ? 'Date' : '${_date!.day} ${_months[_date!.month - 1]}'))),
            const SizedBox(width: 8),
            Expanded(child: OutlinedButton.icon(onPressed: _busy ? null : _pickTime, icon: const Icon(Icons.schedule), label: Text(_time == null ? 'Time' : _time!.format(context)))),
          ]),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: Text('Decoration (${rs(((_options['addons'] as Map?)?['decoration']?['price'] as num?) ?? 0)})'),
            value: _decor ?? false,
            onChanged: _busy ? null : (v) => setState(() => _decor = v),
          ),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: Text('Cake (${rs(((_options['addons'] as Map?)?['cake']?['price'] as num?) ?? 0)})'),
            value: _cake ?? false,
            onChanged: _busy ? null : (v) => setState(() => _cake = v),
          ),
          // The orange button is the main action: planning first, then requesting the booking.
          if (_plan == null)
            FilledButton(onPressed: _busy ? null : _planIt, child: const Text('Plan it'))
          else
            OutlinedButton(onPressed: _busy ? null : _planIt, child: const Text('Plan it')),
          if (_busy) const Padding(padding: EdgeInsets.only(top: 12), child: LinearProgressIndicator()),
          if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error))),
          if (_plan != null) ..._planWidgets(t),
          if (offers.isNotEmpty && _plan == null)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Text('Proposed offers (to be confirmed by the cafe):\n${offers.map((o) => '• $o').join('\n')}', style: t.bodySmall?.copyWith(color: kGrey)),
            ),
          const SizedBox(height: 20),
          Text('My celebration requests', style: t.titleMedium),
          const SizedBox(height: 8),
          if (!_loading && _bookings.isEmpty) const Text('No requests yet.'),
          for (final b in _bookings) _bookingCard(b),
          const SizedBox(height: 12),
          Text('Same item, same price for every student. Offers depend on the booking, never on who you are.', style: t.bodySmall?.copyWith(color: kGrey)),
        ],
      ),
    );
  }

  List<Widget> _planWidgets(TextTheme t) {
    final plan = _plan!;
    final req = plan['request'] as Map;
    final pkg = plan['package'] as Json;
    final lines = (pkg['lines'] as List).cast<Json>();
    final offers = ((pkg['offers'] as List?) ?? const []).cast<Json>();
    final addons = ((pkg['addons'] as List?) ?? const []).cast<Json>();
    final notes = ((pkg['notes'] as List?) ?? const []).cast<String>();
    final maths = ((pkg['maths'] as List?) ?? const []).cast<String>();
    final assumed = ((plan['assumed'] as List?) ?? const []).cast<String>();
    final fits = pkg['fits'] == true;
    final hasTime = req['startsAt'] != null;
    return [
      const SizedBox(height: 16),
      Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${_occasionLabel(req['occasion'])} · ${req['guests']} guests · ${_dietWords[req['diet']] ?? req['diet']}', style: t.titleMedium),
            Text('${_outletLabel(req['outletId'])}${hasTime ? ' · ${_when(req['startsAt'])}' : ''}', style: t.bodySmall?.copyWith(color: kGrey)),
            for (final a in assumed) Padding(padding: const EdgeInsets.only(top: 2), child: Text(a, style: t.bodySmall?.copyWith(color: kGrey))),
            const Divider(),
            for (final l in lines)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(children: [
                  Expanded(child: Text(l['free'] == true ? '${l['name']} (complimentary)' : '${l['name']} × ${l['qty']}')),
                  Text(l['free'] == true ? 'Free' : rs(l['amount'] as num), style: numStyle()),
                ]),
              ),
            for (final a in addons)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(children: [Expanded(child: Text('${a['label']}')), Text(a['free'] == true ? 'Free' : rs(a['amount'] as num), style: numStyle())]),
              ),
            if ((pkg['discount'] as num) > 0)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(children: [Expanded(child: Text('Offers (${pkg['discountPercent']}%)')), Text('-${rs(pkg['discount'] as num)}', style: numStyle())]),
              ),
            const Divider(),
            Row(children: [
              Text('Total', style: t.bodyMedium),
              const SizedBox(width: 8),
              Text(rs(pkg['total'] as num), style: numStyle(size: 18, weight: FontWeight.w500)),
              const Spacer(),
              Text('${rs(pkg['perPerson'] as num)} per person', style: numStyle(size: 14, color: kText2)),
            ]),
            Text('Deposit ${rs(pkg['deposit'] as num)} (simulated)', style: t.bodySmall?.copyWith(color: kGrey)),
            if (!fits)
              Padding(padding: const EdgeInsets.only(top: 6), child: Text('Over your budget by ${rs(pkg['shortfall'] as num)}.', style: TextStyle(color: Theme.of(context).colorScheme.error))),
            for (final n in notes) Padding(padding: const EdgeInsets.only(top: 4), child: Text('• $n', style: t.bodySmall)),
            if (offers.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Text('Proposed offers applied (the cafe confirms):\n${offers.map((o) => '• ${o['label']}').join('\n')}', style: t.bodySmall?.copyWith(color: kGrey)),
              ),
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              title: const Text('Show the maths'),
              children: [for (final m in maths) Align(alignment: Alignment.centerLeft, child: Padding(padding: const EdgeInsets.only(bottom: 4), child: Text(m)))],
            ),
            if (!hasTime) Text('Pick a date and time, then plan again, to request a booking.', style: t.bodySmall?.copyWith(color: kGrey)),
            Align(
              alignment: Alignment.centerRight,
              child: FilledButton(onPressed: _busy || !fits || !hasTime ? null : _book, child: const Text('Request booking')),
            ),
          ]),
        ),
      ),
    ];
  }

  Widget _bookingCard(Json b) {
    final status = '${b['status']}';
    final dep = b['deposit'] as Map?;
    final note = b['note'];
    final lines = ((b['lines'] as List?) ?? const []).cast<Json>();
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text('${_occasionLabel(b['occasion'])} · ${b['guests']} guests', style: const TextStyle(fontWeight: FontWeight.w500))),
            StatusLabel(_statusWords[status] ?? status, status == 'accepted' ? kOk : (status == 'pending' ? kWarn : kGrey)),
          ]),
          Text('${b['outletName']} · ${_when(b['startsAt'])}'),
          Text(lines.map((l) => l['free'] == true ? '1 free ${l['name']}' : '${l['qty']} × ${l['name']}').join(', '), style: Theme.of(context).textTheme.bodySmall?.copyWith(color: kGrey)),
          Text('Total ${rs(b['total'] as num)} · deposit ${rs((dep?['amount'] as num?) ?? 0)} ${_depositWords[dep?['status']] ?? ''}', style: numStyle()),
          if (note != null) Text('Cafe note: $note'),
          if (status == 'pending') Align(alignment: Alignment.centerRight, child: TextButton(onPressed: _busy ? null : () => _cancel(b['id'] as String), child: const Text('Cancel request'))),
        ]),
      ),
    );
  }
}

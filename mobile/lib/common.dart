import 'package:flutter/material.dart';
import 'theme.dart';

export 'theme.dart';

// Rupee amount: whole numbers without decimals, otherwise two decimals.
String rs(num v) {
  final whole = v == v.roundToDouble();
  return '₹${whole ? v.toInt() : v.toStringAsFixed(2)}';
}

// Every screen that shows simulated data carries this label (CLAUDE.md section 4). Quiet, in the mono face.
class SimBadge extends StatelessWidget {
  const SimBadge({super.key});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
        decoration: BoxDecoration(border: Border.all(color: kLine), borderRadius: BorderRadius.circular(6)),
        child: Text('Simulated', style: monoStyle(size: 12, color: kGrey)),
      );
}

// One status look everywhere: a dot and a word, no coloured pills.
class StatusLabel extends StatelessWidget {
  const StatusLabel(this.text, this.color, {super.key});
  final String text;
  final Color color;
  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        Container(width: 8, height: 8, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
        const SizedBox(width: 6),
        Text(text, style: Theme.of(context).textTheme.bodyMedium?.copyWith(color: kText2)),
      ]);
}

// The dashed edge of the token slip. Used on the token card and nowhere else.
class DashedLine extends StatelessWidget {
  const DashedLine({super.key});
  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, c) {
        const dash = 6.0, gap = 4.0;
        final n = ((c.maxWidth + gap) / (dash + gap)).floor();
        return Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [for (var i = 0; i < n; i++) Container(width: dash, height: 1, color: kLineStrong)],
        );
      });
}

// Words the student sees for the kitchen status. The server decides the status; the app never advances it.
const kStatusWords = {'new': 'Pending', 'preparing': 'Preparing', 'ready': "Done, it's hot", 'collected': 'Collected'};

// The token slip: token number in the mono face, a dashed edge, then the live status.
// Pending -> Preparing -> Done, it's hot -> Collected.
class OrderStatusCard extends StatelessWidget {
  const OrderStatusCard({super.key, required this.ticket, this.onOpen, this.onDismiss, this.large = false});
  final Map<String, dynamic> ticket;
  final VoidCallback? onOpen;
  final VoidCallback? onDismiss;
  final bool large;
  static const _steps = ['new', 'preparing', 'ready'];

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final s = (ticket['orderStatus'] as String?) ?? 'new';
    final step = s == 'collected' ? 2 : _steps.indexOf(s).clamp(0, 2);
    final ready = s == 'ready';
    final bar = s == 'collected' ? kGrey : (ready ? kOk : kOrange);
    final word = s == 'collected' ? kGrey : (ready ? kOk : kCharcoal);
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Text('Token', style: tt.bodySmall),
              const SizedBox(width: 12),
              Expanded(child: Text('${ticket['outletName'] ?? ''}', style: tt.bodySmall, textAlign: TextAlign.right, overflow: TextOverflow.ellipsis)),
            ]),
            const SizedBox(height: 4),
            Text('${ticket['token'] ?? ''}', style: monoStyle(size: large ? 64 : 44, weight: FontWeight.w500, color: kCharcoal)),
            const SizedBox(height: 12),
            const DashedLine(),
            const SizedBox(height: 12),
            Text(kStatusWords[s] ?? 'Pending', style: tt.titleLarge?.copyWith(color: word)),
            const SizedBox(height: 8),
            Row(children: [
              for (var i = 0; i < 3; i++)
                Expanded(
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 200),
                    curve: Curves.easeOutCubic,
                    height: 4,
                    margin: EdgeInsets.only(right: i < 2 ? 4 : 0),
                    decoration: BoxDecoration(color: i <= step ? bar : kLineStrong, borderRadius: BorderRadius.circular(2)),
                  ),
                ),
            ]),
            if (ready) Padding(padding: const EdgeInsets.only(top: 8), child: Text('Collect it from the counter', style: tt.bodyMedium)),
            if (onDismiss != null) Align(alignment: Alignment.centerRight, child: TextButton(onPressed: onDismiss, child: const Text('Got it'))),
          ]),
        ),
      ),
    );
  }
}

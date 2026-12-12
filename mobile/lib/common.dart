import 'package:flutter/material.dart';

const kOrange = Color(0xFFFC8019);
const kCharcoal = Color(0xFF282C3F);
const kGrey = Color(0xFF686B78);
const kTint = Color(0xFFFFF3E8);

// Rupee amount: whole numbers without decimals, otherwise two decimals.
String rs(num v) {
  final whole = v == v.roundToDouble();
  return '₹${whole ? v.toInt() : v.toStringAsFixed(2)}';
}

// Every screen that shows simulated data carries this badge (CLAUDE.md section 4).
class SimBadge extends StatelessWidget {
  const SimBadge({super.key});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(color: kTint, borderRadius: BorderRadius.circular(8)),
        child: const Text('Simulated', style: TextStyle(fontSize: 12, color: kOrange, fontWeight: FontWeight.w600)),
      );
}

// Words the student sees for the kitchen status. The server decides the status; the app never advances it.
const kStatusWords = {'new': 'Pending', 'preparing': 'Preparing', 'ready': "Done, it's hot", 'collected': 'Collected'};

// Live order status for a paid ticket: Pending -> Preparing -> Done, it's hot -> Collected.
class OrderStatusCard extends StatelessWidget {
  const OrderStatusCard({super.key, required this.ticket, this.onOpen, this.onDismiss});
  final Map<String, dynamic> ticket;
  final VoidCallback? onOpen;
  final VoidCallback? onDismiss;
  static const _steps = ['new', 'preparing', 'ready'];

  @override
  Widget build(BuildContext context) {
    final s = (ticket['orderStatus'] as String?) ?? 'new';
    final step = s == 'collected' ? 2 : _steps.indexOf(s).clamp(0, 2);
    final ready = s == 'ready';
    final color = s == 'collected' ? kGrey : (ready ? const Color(0xFF2E7D32) : kOrange);
    return Card(
      elevation: 0,
      color: ready ? const Color(0xFFE8F5E9) : kTint,
      margin: const EdgeInsets.only(bottom: 12),
      child: InkWell(
        onTap: onOpen,
        borderRadius: BorderRadius.circular(12),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Token ${ticket['token'] ?? ''}  ·  ${ticket['outletName'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w600, color: kGrey)),
            const SizedBox(height: 4),
            Text(kStatusWords[s] ?? 'Pending', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800, color: color)),
            const SizedBox(height: 8),
            Row(children: [
              for (var i = 0; i < 3; i++)
                Expanded(
                  child: Container(
                    height: 6,
                    margin: EdgeInsets.only(right: i < 2 ? 4 : 0),
                    decoration: BoxDecoration(color: i <= step ? color : Colors.black12, borderRadius: BorderRadius.circular(3)),
                  ),
                ),
            ]),
            if (ready) const Padding(padding: EdgeInsets.only(top: 8), child: Text('Collect it from the counter.')),
            if (onDismiss != null) Align(alignment: Alignment.centerRight, child: TextButton(onPressed: onDismiss, child: const Text('Got it'))),
          ]),
        ),
      ),
    );
  }
}

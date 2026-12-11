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

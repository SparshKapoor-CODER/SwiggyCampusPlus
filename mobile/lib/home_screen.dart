// Signed-in shell: two tabs. "Order" is the combo and counter flow, "My data" is the Data Centre.
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'data_screen.dart';
import 'order_screen.dart';
import 'session.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final s = context.watch<Session>();
    return Scaffold(
      appBar: AppBar(
        title: Text('Hi ${s.name ?? 'there'}'),
        actions: [IconButton(tooltip: 'Sign out', icon: const Icon(Icons.logout), onPressed: () => context.read<Session>().signOut())],
      ),
      body: IndexedStack(index: _tab, children: const [OrderScreen(), DataScreen()]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.restaurant_menu), label: 'Order'),
          NavigationDestination(icon: Icon(Icons.shield_outlined), label: 'My data'),
        ],
      ),
    );
  }
}

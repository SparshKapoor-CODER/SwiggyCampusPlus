// Signed-in shell: four tabs. "Order" is the combo and counter flow, "My orders" is the order history, "My data" is the Data Centre, "Celebrate" is the Party Planner.
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'celebrations_screen.dart';
import 'common.dart';
import 'data_screen.dart';
import 'order_screen.dart';
import 'orders_screen.dart';
import 'session.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _tab = 0;
  static const _titles = ['Order', 'My orders', 'My data', 'Celebrate'];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Row(children: [
          Image.asset('assets/swiggy-mark.png', height: 24),
          const SizedBox(width: 12),
          Text(_titles[_tab]),
        ]),
        actions: [
          const SimBadge(),
          IconButton(tooltip: 'Sign out', icon: const Icon(Icons.logout), onPressed: () => context.read<Session>().signOut()),
          const SizedBox(width: 4),
        ],
      ),
      // The Order tab stays alive (it polls the order status); the others reload each time they are opened.
      body: IndexedStack(index: _tab, children: [
        const OrderScreen(),
        _tab == 1 ? const OrdersScreen() : const SizedBox.shrink(),
        _tab == 2 ? const DataScreen() : const SizedBox.shrink(),
        _tab == 3 ? const CelebrationsScreen() : const SizedBox.shrink(),
      ]),
      bottomNavigationBar: DecoratedBox(
        decoration: const BoxDecoration(border: Border(top: BorderSide(color: kLine))),
        child: NavigationBar(
          selectedIndex: _tab,
          onDestinationSelected: (i) => setState(() => _tab = i),
          destinations: const [
            NavigationDestination(icon: Icon(Icons.restaurant_menu_outlined), selectedIcon: Icon(Icons.restaurant_menu), label: 'Order'),
            NavigationDestination(icon: Icon(Icons.receipt_long_outlined), selectedIcon: Icon(Icons.receipt_long), label: 'My orders'),
            NavigationDestination(icon: Icon(Icons.shield_outlined), selectedIcon: Icon(Icons.shield), label: 'My data'),
            NavigationDestination(icon: Icon(Icons.celebration_outlined), selectedIcon: Icon(Icons.celebration), label: 'Celebrate'),
          ],
        ),
      ),
    );
  }
}

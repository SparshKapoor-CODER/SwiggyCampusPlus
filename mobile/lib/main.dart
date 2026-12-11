import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'home_screen.dart';
import 'login_screen.dart';
import 'session.dart';

void main() {
  runApp(ChangeNotifierProvider(create: (_) => Session()..restore(), child: const CampusApp()));
}

class CampusApp extends StatelessWidget {
  const CampusApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Campus+',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFFFC8019)),
        scaffoldBackgroundColor: Colors.white,
      ),
      home: Consumer<Session>(
        builder: (context, s, _) {
          if (s.loading) return const Scaffold(body: Center(child: CircularProgressIndicator()));
          return s.signedIn ? const HomeScreen() : const LoginScreen();
        },
      ),
    );
  }
}

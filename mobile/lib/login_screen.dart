// Email + one-time code login. The server sends the same reply for any email, so this screen never says whether an email is registered.
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'api.dart';
import 'common.dart';
import 'session.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _email = TextEditingController();
  final _code = TextEditingController();
  bool _codeStep = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _code.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() job) async {
    setState(() { _busy = true; _error = null; });
    try {
      await job();
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _sendCode() => _run(() async {
        await context.read<Session>().api.requestCode(_email.text.trim().toLowerCase());
        if (mounted) setState(() => _codeStep = true);
      });

  Future<void> _verify() => _run(() async {
        await context.read<Session>().signIn(_email.text.trim().toLowerCase(), _code.text.trim());
      });

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(children: [
                    Image.asset('assets/swiggy-mark.png', height: 32),
                    const SizedBox(width: 12),
                    Text('Campus+', style: t.headlineSmall?.copyWith(fontSize: 28)),
                  ]),
                  const SizedBox(height: 8),
                  Text('Sign in with your college email', style: t.bodyLarge?.copyWith(color: kText2)),
                  const SizedBox(height: 32),
                  if (!_codeStep) ...[
                    TextField(
                      controller: _email,
                      keyboardType: TextInputType.emailAddress,
                      autofillHints: const [AutofillHints.email],
                      decoration: const InputDecoration(labelText: 'College email'),
                      onSubmitted: (_) => _busy ? null : _sendCode(),
                    ),
                    const SizedBox(height: 16),
                    FilledButton(onPressed: _busy ? null : _sendCode, child: const Text('Send code')),
                  ] else ...[
                    Text('If that email is registered, a 6-digit code is on its way. It works for 10 minutes.', style: t.bodyMedium),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _code,
                      keyboardType: TextInputType.number,
                      maxLength: 6,
                      decoration: const InputDecoration(labelText: '6-digit code', counterText: ''),
                      onSubmitted: (_) => _busy ? null : _verify(),
                    ),
                    const SizedBox(height: 8),
                    FilledButton(onPressed: _busy ? null : _verify, child: const Text('Sign in')),
                    TextButton(
                      onPressed: _busy ? null : () => setState(() { _codeStep = false; _code.clear(); _error = null; }),
                      child: const Text('Use a different email or get a new code'),
                    ),
                  ],
                  if (_busy) const Padding(padding: EdgeInsets.only(top: 16), child: LinearProgressIndicator()),
                  if (_error != null) Padding(padding: const EdgeInsets.only(top: 16), child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error))),
                  const SizedBox(height: 24),
                  const Align(alignment: Alignment.centerLeft, child: SimBadge()),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

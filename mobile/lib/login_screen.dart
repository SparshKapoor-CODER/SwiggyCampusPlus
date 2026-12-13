// Email + one-time code login, and Create account. The server sends the same reply for any valid email, so this screen
// never says whether an email is registered. Create account uses the same emailed code; the account is made when it is verified.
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
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _code = TextEditingController();
  bool _signup = false; // false = sign in, true = create account
  bool _codeStep = false;
  bool _busy = false;
  String _diet = 'veg';
  bool _personalised = false; // opt-in: off unless the student ticks it
  String? _error;

  static const _diets = {'veg': 'Vegetarian', 'eggetarian': 'Eggetarian', 'non-veg': 'Non-vegetarian'};

  @override
  void dispose() {
    _name.dispose();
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

  void _switchMode() => setState(() { _signup = !_signup; _codeStep = false; _code.clear(); _error = null; });

  Future<void> _sendCode() => _run(() async {
        final api = context.read<Session>().api;
        final email = _email.text.trim().toLowerCase();
        if (_signup) {
          await api.requestSignupCode(name: _name.text.trim(), email: email, diet: _diet, personalised: _personalised);
        } else {
          await api.requestCode(email);
        }
        if (mounted) setState(() => _codeStep = true);
      });

  // Same call for both modes: for a new student the server creates the account once the code checks out.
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
                  Text(_signup ? 'Create your account with your college email' : 'Sign in with your college email', style: t.bodyLarge?.copyWith(color: kText2)),
                  const SizedBox(height: 32),
                  if (!_codeStep) ...[
                    if (_signup) ...[
                      TextField(
                        controller: _name,
                        textCapitalization: TextCapitalization.words,
                        autofillHints: const [AutofillHints.name],
                        decoration: const InputDecoration(labelText: 'Your name'),
                      ),
                      const SizedBox(height: 12),
                    ],
                    TextField(
                      controller: _email,
                      keyboardType: TextInputType.emailAddress,
                      autofillHints: const [AutofillHints.email],
                      decoration: InputDecoration(
                        labelText: 'College email',
                        helperText: _signup ? 'Like name.24bai10017@vitbhopal.ac.in. Your registration number is read from it.' : null,
                        helperMaxLines: 2,
                      ),
                      onSubmitted: (_) => (_busy || _signup) ? null : _sendCode(),
                    ),
                    if (_signup) ...[
                      const SizedBox(height: 12),
                      DropdownButtonFormField<String>(
                        initialValue: _diet,
                        decoration: const InputDecoration(labelText: 'Diet', helperText: 'You choose it; it is never guessed from orders.'),
                        items: [for (final e in _diets.entries) DropdownMenuItem(value: e.key, child: Text(e.value))],
                        onChanged: (v) => setState(() => _diet = v ?? 'veg'),
                      ),
                      const SizedBox(height: 4),
                      CheckboxListTile(
                        contentPadding: EdgeInsets.zero,
                        controlAffinity: ListTileControlAffinity.leading,
                        value: _personalised,
                        onChanged: (v) => setState(() => _personalised = v ?? false),
                        title: const Text('Suggest combos from my preferences and order history'),
                        subtitle: const Text('Optional. You can change this any time in My data.'),
                      ),
                    ],
                    const SizedBox(height: 16),
                    FilledButton(onPressed: _busy ? null : _sendCode, child: Text(_signup ? 'Create account' : 'Send code')),
                  ] else ...[
                    Text(
                      _signup
                          ? 'If that email can be used, a 6-digit code is on its way. It works for 10 minutes. Enter it to finish creating your account.'
                          : 'If that email is registered, a 6-digit code is on its way. It works for 10 minutes.',
                      style: t.bodyMedium,
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _code,
                      keyboardType: TextInputType.number,
                      maxLength: 6,
                      decoration: const InputDecoration(labelText: '6-digit code', counterText: ''),
                      onSubmitted: (_) => _busy ? null : _verify(),
                    ),
                    const SizedBox(height: 8),
                    FilledButton(onPressed: _busy ? null : _verify, child: Text(_signup ? 'Verify and create account' : 'Sign in')),
                    TextButton(
                      onPressed: _busy ? null : () => setState(() { _codeStep = false; _code.clear(); _error = null; }),
                      child: const Text('Use a different email or get a new code'),
                    ),
                  ],
                  if (!_codeStep)
                    TextButton(
                      onPressed: _busy ? null : _switchMode,
                      child: Text(_signup ? 'Already have an account? Sign in' : 'New here? Create account'),
                    ),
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
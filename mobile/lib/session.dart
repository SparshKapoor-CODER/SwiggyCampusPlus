// Who is signed in. The token lives in secure storage so the phone stays signed in (the server allows about 90 days).
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'api.dart';

class Session extends ChangeNotifier {
  Session() {
    api = ApiClient(onSignedOut: _expired);
  }

  late final ApiClient api;
  static const _store = FlutterSecureStorage();

  bool loading = true;
  String? name;
  bool get signedIn => api.token != null;

  Future<void> restore() async {
    api.token = await _store.read(key: 'token');
    name = await _store.read(key: 'name');
    loading = false;
    notifyListeners();
  }

  Future<void> signIn(String email, String code) async {
    final r = await api.verifyCode(email, code);
    api.token = r['token'] as String;
    name = r['name'] as String?;
    await _store.write(key: 'token', value: api.token);
    await _store.write(key: 'name', value: name ?? '');
    notifyListeners();
  }

  Future<void> signOut() async {
    try {
      await api.logout(); // revokes the device session on the server, so the token stops working at once
    } catch (_) {/* signing out locally anyway */}
    await _clear();
  }

  void _expired() => _clear();

  Future<void> _clear() async {
    api.token = null;
    name = null;
    await _store.deleteAll();
    notifyListeners();
  }
}

// All server calls for the student app. The token goes in the Authorization header; the server decides whose data it is.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;

class ApiException implements Exception {
  ApiException(this.status, this.code);
  final int status; // 0 means the server could not be reached
  final String code;

  static const _messages = {
    'network': 'Cannot reach the server. Is it running, and did you run adb reverse tcp:4000 tcp:4000?',
    'email-invalid': 'Enter a valid email address.',
    'email-domain': 'Use your college email ending in @vitbhopal.ac.in.',
    'email-not-college': 'That does not look like a student email. It should look like name.24bai10017@vitbhopal.ac.in.',
    'name-invalid': 'Enter your name using letters only (2 to 60 characters).',
    'too-many-requests': 'Too many requests. Wait a minute and try again.',
    'invalid-or-expired-code': 'That code is wrong or has expired.',
    'too-many-attempts': 'Too many attempts. Wait a few minutes and try again.',
    'not-signed-in': 'Please sign in again.',
    'ticket-in-progress': 'You already have an order at the counter. Finish or cancel it first.',
    'cannot-go-cheaper': 'This is already the lowest budget.',
    'budget-invalid': 'Choose a budget between ₹20 and ₹300.',
    'outlet-not-found': 'That outlet was not found.',
    'item-unavailable': 'One of the items is not available right now.',
    'ticket-closed': 'This order has ended.',
    'already-paid': 'This order is already paid.',
    'no-pending-request': 'There is no payment request right now.',
    'ticket-changed': 'The order changed at the counter. Check it again.',
    'wrong-state': 'That is not possible at this step.',
    'ticket-not-found': 'Order not found.',
    'not-ready': 'This order is not ready to collect yet.',
    'diet-invalid': 'Choose veg, eggetarian or non-veg.',
    'birthday-invalid': 'That birthday is not valid.',
    'consent-invalid': 'That setting could not be changed.',
    'item-unknown': 'That item is not on any menu.',
    'list-full': 'That list is full.',
    'confirm-required': 'Please confirm first.',
    'nothing-to-update': 'Nothing to change.',
    'guests-required': 'Say how many guests are coming.',
    'guests-invalid': 'Choose between 4 and 15 guests.',
    'occasion-invalid': 'Choose one of the occasions.',
    'party-budget-invalid': 'Enter a budget between ₹1 and ₹50,000.',
    'outlet-no-celebrations': 'That outlet does not take celebrations.',
    'time-invalid': 'That date and time is not valid.',
    'time-required': 'Pick a date and time first.',
    'too-soon': 'Book at least 6 hours ahead.',
    'too-far': 'Book at most 30 days ahead.',
    'menu-too-small': 'This menu has too few items for a party package.',
    'over-budget': 'The package is over your budget. Raise the budget or change the plan.',
    'package-changed': 'The package changed. Plan it again to see the new total.',
    'too-many-bookings': 'You already have 3 open celebration requests.',
    'duplicate-booking': 'You already requested this outlet at that time.',
    'booking-not-found': 'Booking not found.',
    'booking-closed': 'Only a request that is still waiting can be cancelled here.',
  };
  String get message => _messages[code] ?? 'Something went wrong ($code).';
  @override
  String toString() => message;
}

typedef Json = Map<String, dynamic>;

class ApiClient {
  ApiClient({this.onSignedOut});

  // Debug builds reach the PC through: adb reverse tcp:4000 tcp:4000
  static const base = 'http://localhost:4000';

  String? token;
  final void Function()? onSignedOut;

  Future<Json> _send(String method, String path, [Json? body]) async {
    final uri = Uri.parse('$base$path');
    final headers = {'Content-Type': 'application/json', if (token != null) 'Authorization': 'Bearer $token'};
    final http.Response r;
    try {
      final f = switch (method) {
        'GET' => http.get(uri, headers: headers),
        'PATCH' => http.patch(uri, headers: headers, body: jsonEncode(body ?? {})),
        _ => http.post(uri, headers: headers, body: jsonEncode(body ?? {})),
      };
      r = await f.timeout(const Duration(seconds: 10));
    } on TimeoutException {
      throw ApiException(0, 'network');
    } on SocketException {
      throw ApiException(0, 'network');
    } on http.ClientException {
      throw ApiException(0, 'network');
    }
    Json data = {};
    try {
      if (r.body.isNotEmpty) data = jsonDecode(r.body) as Json;
    } catch (_) {/* not JSON */}
    if (r.statusCode >= 400) {
      final code = (data['error'] as String?) ?? 'server-error';
      // A signed-in request refused with 401: the device session ended (logout elsewhere, expired).
      if (r.statusCode == 401 && token != null) onSignedOut?.call();
      throw ApiException(r.statusCode, code);
    }
    return data;
  }

  List<Json> _list(dynamic v) => ((v as List?) ?? const []).cast<Json>();

  // login
  Future<void> requestCode(String email) => _send('POST', '/api/auth/student/request-code', {'email': email});
  // Create account: sends the same kind of code. The account is made when verifyCode succeeds.
  Future<void> requestSignupCode({required String name, required String email, required String diet, required bool personalised}) =>
      _send('POST', '/api/auth/student/signup/request-code', {'name': name, 'email': email, 'diet': diet, 'personalised': personalised});
  Future<Json> verifyCode(String email, String code) => _send('POST', '/api/auth/student/verify-code', {'email': email, 'code': code});
  Future<void> logout() => _send('POST', '/api/auth/logout');

  // student data
  Future<Json> me() => _send('GET', '/api/student/me');
  Future<Json> profile() => _send('GET', '/api/student/profile');
  Future<Json> dataCentre() => _send('GET', '/api/student/data-centre');
  Future<Json> updateProfile(Json fields) => _send('PATCH', '/api/student/profile', fields);
  Future<Json> updateConsent(Json fields) => _send('PATCH', '/api/student/consent', fields);
  Future<void> removeNotForMe(String itemName) => _send('POST', '/api/student/dont-show/remove', {'itemName': itemName});
  Future<Json> deleteHistory() => _send('POST', '/api/student/history/delete', {'confirm': true});
  // Public outlet menu (items with id, name, category, price, diet, available). The server marks out-of-stock items.
  Future<List<Json>> menu(String outletId) async {
    final r = await _send('GET', '/api/menu/$outletId');
    final d = r['data'];
    return _list(d is Map ? d['items'] : (d is List ? d : r['items']));
  }
  Future<List<Json>> outlets() async => _list((await _send('GET', '/api/outlets'))['data']);

  // cafe cards for the home screen (name, type, hours, open now)
  Future<List<Json>> cafes() async => _list((await _send('GET', '/api/student/outlets'))['outlets']);
  // Saves the search text without the student's ID. Failure is ignored: it must never get in the way of ordering.
  Future<void> logSearch(String text) async {
    try {
      await _send('POST', '/api/student/search-log', {'text': text});
    } on ApiException catch (_) {}
  }

  // combos
  Future<Json> combos({required String outletId, required num budget, bool cheaper = false}) =>
      _send('POST', '/api/student/combos', {'outletId': outletId, 'budget': budget, if (cheaper) 'cheaper': true});
  Future<void> notForMe(String itemName) => _send('POST', '/api/student/dont-show', {'itemName': itemName});

  // celebrations (Party Planner). The server prices every package from the outlet menu; the app only shows it.
  Future<Json> celebrationOptions() => _send('GET', '/api/student/celebrations/options');
  Future<Json> planParty(Json body) => _send('POST', '/api/student/celebrations/plan', body);
  Future<Json> requestBooking(Json body) async => (await _send('POST', '/api/student/celebrations/bookings', body))['booking'] as Json;
  Future<List<Json>> bookings() async => _list((await _send('GET', '/api/student/celebrations/bookings'))['bookings']);
  Future<Json> cancelBooking(String id) async => (await _send('POST', '/api/student/celebrations/bookings/$id/cancel'))['booking'] as Json;

  // tickets
  Future<Json> createTicket(String outletId, List<Json> items) async =>
      (await _send('POST', '/api/student/tickets', {'outletId': outletId, 'items': items}))['ticket'] as Json;
  Future<List<Json>> tickets() async => _list((await _send('GET', '/api/student/tickets'))['tickets']);
  Future<Json> ticket(String id) async => (await _send('GET', '/api/student/tickets/$id'))['ticket'] as Json;
  Future<Json> _ticketPost(String id, String action) async => (await _send('POST', '/api/student/tickets/$id/$action'))['ticket'] as Json;
  Future<Json> cancelTicket(String id) => _ticketPost(id, 'cancel');
  Future<Json> payTicket(String id) => _ticketPost(id, 'pay');
  Future<Json> declineUpi(String id) => _ticketPost(id, 'decline-upi');
  Future<Json> shareCode() => _send('POST', '/api/student/share-code');
  // Last step of an order: the student has picked it up. Stored on the server, so the card stays gone after a restart.
  // The reply is not used; the callers reload the ticket list or ticket afterwards.
  Future<void> markCollected(String id) => _send('POST', '/api/student/tickets/$id/collected');
}
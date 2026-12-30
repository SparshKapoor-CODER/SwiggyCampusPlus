// Plain word matching for the two search bars. /api/search (phase 5) replaces this.
import 'package:flutter/material.dart';
import 'common.dart';

const kSearchNotice = 'Searches are saved without your name or ID for a college project.';

List<String> _words(String q) => q.toLowerCase().split(RegExp(r'[^a-z0-9]+')).where((w) => w.isNotEmpty).toList();

// Entries containing every word; if there are none, entries containing any word of 3+ letters, best first.
List<T> matching<T>(List<T> all, String query, String Function(T) textOf) {
  final words = _words(query);
  if (words.isEmpty) return all;
  int hits(T e, Iterable<String> ws) {
    final text = textOf(e).toLowerCase();
    return ws.where(text.contains).length;
  }

  final every = all.where((e) => hits(e, words) == words.length).toList();
  if (every.isNotEmpty) return every;
  final long = words.where((w) => w.length >= 3);
  return all.where((e) => hits(e, long) > 0).toList()..sort((a, b) => hits(b, long).compareTo(hits(a, long)));
}

class SearchBox extends StatelessWidget {
  const SearchBox({super.key, required this.controller, required this.hint, required this.onChanged, required this.onSubmitted});
  final TextEditingController controller;
  final String hint;
  final ValueChanged<String> onChanged;
  final ValueChanged<String> onSubmitted;

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        TextField(
          controller: controller,
          maxLength: 200,
          textInputAction: TextInputAction.search,
          onChanged: onChanged,
          onSubmitted: onSubmitted,
          decoration: InputDecoration(
            hintText: hint,
            counterText: '',
            prefixIcon: const Icon(Icons.search),
            suffixIcon: controller.text.isEmpty
                ? null
                : IconButton(tooltip: 'Clear', icon: const Icon(Icons.close), onPressed: () { controller.clear(); onChanged(''); }),
          ),
        ),
        const SizedBox(height: 4),
        Text(kSearchNotice, style: Theme.of(context).textTheme.bodySmall?.copyWith(color: kGrey)),
      ]);
}

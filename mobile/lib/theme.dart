// Campus+ design tokens and the one ThemeData (Phase U). Screens never pick their own colour, weight or radius:
// they read these constants or the theme. Same values as client/tailwind.config.js.
import 'package:flutter/material.dart';

const kOrange = Color(0xFFFC8019); // the one primary action per screen, live status. Never text on white (2.5:1).
const kOrangeInk = Color(0xFFB45309); // orange for text on light surfaces (5:1)
const kCharcoal = Color(0xFF282C3F); // primary text, selected chips (13.8:1 on white, 5.4:1 on orange)
const kText2 = Color(0xFF4B4F5E); // secondary text
const kGrey = Color(0xFF686B78); // labels and meta
const kPage = Color(0xFFFAFAFA);
const kCard = Colors.white;
const kRaised = Color(0xFFF4F4F5);
const kLine = Color(0x1A282C3F); // hairline, 10%
const kLineStrong = Color(0x29282C3F); // control borders, 16%
const kOk = Color(0xFF15803D);
const kBad = Color(0xFFDC2626);
const kWarn = Color(0xFFA16207);

const double kRControl = 10; // buttons, fields, small boxes
const double kRCard = 14; // cards

// Tokens, codes and small labels use the mono face; ₹ is not in it, so it falls back to Figtree.
TextStyle monoStyle({double size = 14, FontWeight weight = FontWeight.w400, Color? color, double? letterSpacing}) => TextStyle(
      fontFamily: 'JetBrains Mono',
      fontFamilyFallback: const ['Figtree'],
      fontSize: size,
      fontWeight: weight,
      color: color,
      letterSpacing: letterSpacing,
    );

// Money and counts: the normal face with figures of equal width, so columns line up.
TextStyle numStyle({double? size, FontWeight? weight, Color? color}) => TextStyle(
      fontSize: size,
      fontWeight: weight,
      color: color,
      fontFeatures: const [FontFeature.tabularFigures()],
    );

ThemeData buildTheme() {
  const scheme = ColorScheme(
    brightness: Brightness.light,
    primary: kOrange,
    onPrimary: kCharcoal,
    secondary: kCharcoal,
    onSecondary: Colors.white,
    secondaryContainer: kCharcoal, // selected chips
    onSecondaryContainer: Colors.white,
    error: kBad,
    onError: Colors.white,
    surface: kCard,
    onSurface: kCharcoal,
    onSurfaceVariant: kGrey,
    outline: kLineStrong,
    outlineVariant: kLine,
    surfaceTint: Colors.transparent,
  );
  final base = ThemeData(useMaterial3: true, colorScheme: scheme, fontFamily: 'Figtree');
  final t = base.textTheme.apply(bodyColor: kCharcoal, displayColor: kCharcoal);
  final text = t.copyWith(
    headlineSmall: t.headlineSmall?.copyWith(fontSize: 24, fontWeight: FontWeight.w500, height: 1.25),
    titleLarge: t.titleLarge?.copyWith(fontSize: 20, fontWeight: FontWeight.w500, height: 1.25),
    titleMedium: t.titleMedium?.copyWith(fontSize: 16, fontWeight: FontWeight.w500),
    titleSmall: t.titleSmall?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
    bodyLarge: t.bodyLarge?.copyWith(fontSize: 16, fontWeight: FontWeight.w400),
    bodyMedium: t.bodyMedium?.copyWith(fontSize: 14, fontWeight: FontWeight.w400, height: 1.4),
    bodySmall: t.bodySmall?.copyWith(fontSize: 12, fontWeight: FontWeight.w400, color: kGrey, height: 1.4),
    labelLarge: t.labelLarge?.copyWith(fontSize: 14, fontWeight: FontWeight.w500),
    labelMedium: t.labelMedium?.copyWith(fontSize: 12, fontWeight: FontWeight.w500),
  );
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(kRControl));
  return base.copyWith(
    scaffoldBackgroundColor: kPage,
    textTheme: text,
    splashFactory: NoSplash.splashFactory,
    highlightColor: kRaised,
    dividerColor: kLine,
    dividerTheme: const DividerThemeData(color: kLine, thickness: 1, space: 16),
    iconTheme: const IconThemeData(size: 20, color: kGrey),
    appBarTheme: AppBarTheme(
      backgroundColor: kCard,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: text.titleLarge,
      shape: const Border(bottom: BorderSide(color: kLine)),
    ),
    cardTheme: CardThemeData(
      color: kCard,
      elevation: 0,
      margin: EdgeInsets.zero,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(kRCard), side: const BorderSide(color: kLine)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: kOrange,
        foregroundColor: kCharcoal,
        disabledBackgroundColor: kRaised,
        disabledForegroundColor: kGrey,
        minimumSize: const Size(0, 44),
        padding: const EdgeInsets.symmetric(horizontal: 20),
        elevation: 0,
        shape: shape,
        textStyle: text.labelLarge,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: kCharcoal,
        disabledForegroundColor: kGrey,
        side: const BorderSide(color: kLineStrong),
        minimumSize: const Size(0, 44),
        padding: const EdgeInsets.symmetric(horizontal: 20),
        shape: shape,
        textStyle: text.labelLarge,
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(foregroundColor: kCharcoal, disabledForegroundColor: kGrey, shape: shape, textStyle: text.labelLarge),
    ),
    inputDecorationTheme: InputDecorationThemeData(
      filled: true,
      fillColor: kCard,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
      labelStyle: const TextStyle(color: kGrey),
      hintStyle: const TextStyle(color: kGrey),
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(kRControl), borderSide: const BorderSide(color: kLineStrong)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(kRControl), borderSide: const BorderSide(color: kLineStrong)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(kRControl), borderSide: const BorderSide(color: kCharcoal, width: 2)),
      errorBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(kRControl), borderSide: const BorderSide(color: kBad)),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: kCard,
      side: const BorderSide(color: kLineStrong),
      shape: shape,
      showCheckmark: false,
      labelStyle: text.bodyMedium,
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Colors.white : kGrey),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? kCharcoal : kRaised),
      trackOutlineColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? Colors.transparent : kLineStrong),
    ),
    sliderTheme: const SliderThemeData(
      trackHeight: 4,
      activeTrackColor: kCharcoal,
      inactiveTrackColor: kLineStrong,
      thumbColor: kCharcoal,
      overlayColor: Color(0x14282C3F),
      valueIndicatorColor: kCharcoal,
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: kCharcoal, linearTrackColor: kRaised, circularTrackColor: kRaised),
    listTileTheme: ListTileThemeData(
      iconColor: kGrey,
      titleTextStyle: text.bodyLarge?.copyWith(fontWeight: FontWeight.w500),
      subtitleTextStyle: text.bodyMedium?.copyWith(color: kGrey),
    ),
    expansionTileTheme: const ExpansionTileThemeData(
      shape: Border(),
      collapsedShape: Border(),
      tilePadding: EdgeInsets.zero,
      iconColor: kGrey,
      collapsedIconColor: kGrey,
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: kCard,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      titleTextStyle: text.titleLarge,
    ),
    snackBarTheme: SnackBarThemeData(
      backgroundColor: kCharcoal,
      contentTextStyle: text.bodyMedium?.copyWith(color: Colors.white),
      behavior: SnackBarBehavior.floating,
      shape: shape,
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: kCard,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      height: 64,
      indicatorColor: kRaised,
      labelTextStyle: WidgetStateProperty.resolveWith(
        (s) => text.labelMedium?.copyWith(color: s.contains(WidgetState.selected) ? kCharcoal : kGrey),
      ),
      iconTheme: WidgetStateProperty.resolveWith(
        (s) => IconThemeData(size: 22, color: s.contains(WidgetState.selected) ? kCharcoal : kGrey),
      ),
    ),
  );
}

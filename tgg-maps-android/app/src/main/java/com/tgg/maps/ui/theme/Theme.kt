package com.tgg.maps.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// TGG black-and-gold 2027 palette.
val TggBlack = Color(0xFF070708)
val TggObsidian = Color(0xFF0C0C0F)
val TggPanel = Color(0xFF151318)
val TggPanelHigh = Color(0xFF1F1C22)
val TggGold = Color(0xFFD4AF37)
val TggGoldBright = Color(0xFFFFD75E)
val TggGoldSoft = Color(0xFFF4E7C0)
val TggText = Color(0xFFF6F2E8)
val TggDim = Color(0xFFA79E8C)
val TggLine = Color(0xFF322C22)
val TggOk = Color(0xFF7BD88F)
val TggDanger = Color(0xFFE4675C)
val TggInfo = Color(0xFF7FB8E6)

private val TggColorScheme = darkColorScheme(
    primary = TggGold,
    onPrimary = TggBlack,
    primaryContainer = Color(0xFF3A2F12),
    onPrimaryContainer = TggGoldSoft,
    secondary = TggGoldBright,
    onSecondary = TggBlack,
    tertiary = TggGoldSoft,
    onTertiary = TggBlack,
    background = TggBlack,
    onBackground = TggText,
    surface = TggPanel,
    onSurface = TggText,
    surfaceVariant = TggPanelHigh,
    onSurfaceVariant = TggDim,
    outline = TggLine,
    outlineVariant = TggLine,
    error = TggDanger,
    onError = TggBlack,
)

private val TggTypography = Typography(
    headlineSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Black,
        fontSize = 22.sp,
        letterSpacing = 1.4.sp,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 19.sp,
        letterSpacing = 0.2.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    bodySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontSize = 12.sp,
        lineHeight = 17.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 10.sp,
        letterSpacing = 1.2.sp,
    ),
)

private val TggShapes = Shapes(
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp),
)

@Composable
fun TggMapsTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = TggColorScheme,
        typography = TggTypography,
        shapes = TggShapes,
        content = content,
    )
}

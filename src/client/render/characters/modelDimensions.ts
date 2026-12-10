/**
 * Centralized procedural geometry and CanvasTexture dimensions for Minh (#07), Lan (#12),
 * and the shared badminton racket assembly (F5). Values match `bear.ts`, `rabbit.ts`,
 * `toonMaterial.ts`, and `rigTypes.ts` bit-for-bit without changing silhouettes or draw calls.
 */

/** Geometry radii, segment counts, scales, and joint-local offsets for bear Minh (height 1.75 m). */
export const MINH_MODEL_DIM = {
  pelvis: {
    shortsTopRadiusM: 0.168, // m
    shortsBottomRadiusM: 0.165, // m
    shortsHeightM: 0.13, // m
    shortsSegs: 16, // segments
    shortsOffsetYM: 0.015, // m
    tailRadiusM: 0.064, // m
    tailWidthSegs: 10, // segments
    tailHeightSegs: 8, // segments
    tailOffsetXM: -0.185, // m
    tailOffsetYM: -0.02, // m
  },
  torso: {
    topRadiusM: 0.158, // m
    bottomRadiusM: 0.195, // m
    heightM: 0.44, // m
    segs: 20, // segments
    offsetYM: 0.24, // m
  },
  head: {
    radiusM: 0.295, // m
    widthSegs: 22, // segments
    heightSegs: 16, // segments
    scaleX: 0.86, // scale
    scaleY: 0.98, // scale
    scaleZ: 1.02, // scale
    offsetYM: 0.31, // m
    muzzleRadiusM: 0.095, // m
    muzzleWidthSegs: 14, // segments
    muzzleHeightSegs: 10, // segments
    muzzleScaleX: 0.82, // scale
    muzzleScaleY: 0.72, // scale
    muzzleScaleZ: 1.15, // scale
    muzzleOffsetXM: 0.215, // m
    muzzleOffsetYM: 0.255, // m
    noseRadiusM: 0.032, // m
    noseWidthSegs: 10, // segments
    noseHeightSegs: 8, // segments
    noseScaleX: 0.85, // scale
    noseScaleY: 0.65, // scale
    noseScaleZ: 1.15, // scale
    noseOffsetXM: 0.29, // m
    noseOffsetYM: 0.285, // m
    headbandMajorRadiusM: 0.26, // m
    headbandTubeRadiusM: 0.025, // m
    headbandRadialSegs: 8, // segments
    headbandTubularSegs: 22, // segments
    headbandScaleX: 0.86, // scale
    headbandScaleY: 1.0, // scale
    headbandScaleZ: 1.02, // scale
    headbandTiltZRad: -0.14, // rad
    headbandOffsetYM: 0.45, // m
  },
  ears: {
    outerRadiusM: 0.115, // m
    outerWidthSegs: 14, // segments
    outerHeightSegs: 10, // segments
    outerScaleX: 0.76, // scale
    outerScaleY: 0.96, // scale
    outerScaleZ: 1.0, // scale
    outerOffsetYM: 0.07, // m
    padRadiusM: 0.072, // m
    padWidthSegs: 10, // segments
    padHeightSegs: 8, // segments
    padScaleX: 0.62, // scale
    padScaleY: 0.84, // scale
    padScaleZ: 0.86, // scale
    padOffsetXM: 0.042, // m
    padOffsetYM: 0.07, // m
    pivotOffsetYM: 0.565, // m
    pivotOffsetZM: 0.205, // m
  },
  arms: {
    upperRadiusM: 0.068, // m
    upperCapTrimM: 0.12, // m
    forearmRadiusM: 0.056, // m
    forearmCapTrimM: 0.11, // m
    minCapsuleLenM: 0.02, // m
    capSegs: 4, // segments
    radialSegs: 10, // segments
    pawRadiusM: 0.062, // m
    pawWidthSegs: 10, // segments
    pawHeightSegs: 8, // segments
  },
  legs: {
    thighTopRadiusM: 0.082, // m
    thighBottomRadiusM: 0.072, // m
    thighSegs: 12, // segments
    shinRadiusM: 0.058, // m
    shinCapTrimM: 0.116, // m
    minCapsuleLenM: 0.02, // m
    capSegs: 4, // segments
    radialSegs: 10, // segments
  },
  shoes: {
    upperRadiusM: 0.052, // m
    upperLenM: 0.1, // m
    upperCapSegs: 4, // segments
    upperRadialSegs: 10, // segments
    upperScaleZ: 1.25, // scale
    upperOffsetXM: 0.042, // m
    upperOffsetYM: -0.032, // m
    soleTopRadiusM: 0.074, // m
    soleBottomRadiusM: 0.078, // m
    soleHeightM: 0.024, // m
    soleSegs: 14, // segments
    soleScaleX: 1.42, // scale
    soleOffsetXM: 0.042, // m
    soleOffsetYM: -0.088, // m
  },
} as const;

/** Geometry radii, segment counts, scales, and joint-local offsets for rabbit Lan (height 1.65 m). */
export const LAN_MODEL_DIM = {
  pelvis: {
    skirtTopRadiusM: 0.14, // m
    skirtBottomRadiusM: 0.25, // m
    skirtHeightM: 0.22, // m
    skirtSegs: 20, // segments
    skirtOffsetYM: -0.055, // m
    tailRadiusM: 0.072, // m
    tailWidthSegs: 12, // segments
    tailHeightSegs: 8, // segments
    tailOffsetXM: -0.21, // m
    tailOffsetYM: -0.07, // m
  },
  torso: {
    topRadiusM: 0.135, // m
    bottomRadiusM: 0.165, // m
    heightM: 0.4, // m
    segs: 20, // segments
    offsetYM: 0.22, // m
  },
  head: {
    radiusM: 0.24, // m
    widthSegs: 22, // segments
    heightSegs: 16, // segments
    scaleX: 0.88, // scale
    scaleY: 0.98, // scale
    scaleZ: 1.04, // scale
    offsetYM: 0.24, // m
  },
  ears: {
    outerRadiusM: 0.055, // m
    outerLenM: 0.2, // m
    outerCapSegs: 4, // segments
    outerRadialSegs: 12, // segments
    outerScaleX: 0.58, // scale
    outerScaleY: 1.0, // scale
    outerScaleZ: 1.08, // scale
    outerOffsetYM: 0.155, // m
    innerRadiusM: 0.036, // m
    innerLenM: 0.16, // m
    innerCapSegs: 4, // segments
    innerRadialSegs: 10, // segments
    innerScaleX: 0.4, // scale
    innerScaleY: 1.0, // scale
    innerScaleZ: 0.85, // scale
    innerOffsetXM: 0.022, // m
    innerOffsetYM: 0.15, // m
    bowWingRadiusM: 0.032, // m
    bowWingHeightM: 0.052, // m
    bowWingSegs: 8, // segments
    bowWingYawRad: 0.35, // rad
    bowWingOffsetXM: 0.036, // m
    bowOffsetYM: 0.045, // m
    bowLeftWingOffsetZM: -0.068, // m
    bowRightWingOffsetZM: -0.022, // m
    bowKnotRadiusM: 0.018, // m
    bowKnotWidthSegs: 8, // segments
    bowKnotHeightSegs: 6, // segments
    bowKnotOffsetXM: 0.04, // m
    bowKnotOffsetZM: -0.045, // m
    pivotOffsetYM: 0.42, // m
    pivotOffsetZM: 0.115, // m
  },
  arms: {
    upperRadiusM: 0.058, // m
    upperCapTrimM: 0.1, // m
    forearmRadiusM: 0.048, // m
    forearmCapTrimM: 0.1, // m
    minCapsuleLenM: 0.02, // m
    capSegs: 4, // segments
    radialSegs: 10, // segments
    wristbandRadiusM: 0.054, // m
    wristbandHeightM: 0.042, // m
    wristbandSegs: 12, // segments
    wristbandOffsetRatio: 0.72, // ratio of forearmLengthM
    pawRadiusM: 0.052, // m
    pawWidthSegs: 10, // segments
    pawHeightSegs: 8, // segments
  },
  legs: {
    thighRadiusM: 0.056, // m
    thighCapTrimM: 0.1, // m
    shinRadiusM: 0.048, // m
    shinCapTrimM: 0.096, // m
    minCapsuleLenM: 0.02, // m
    capSegs: 4, // segments
    radialSegs: 10, // segments
  },
  shoes: {
    upperRadiusM: 0.048, // m
    upperLenM: 0.095, // m
    upperCapSegs: 4, // segments
    upperRadialSegs: 10, // segments
    upperScaleZ: 1.2, // scale
    upperOffsetXM: 0.04, // m
    upperOffsetYM: -0.034, // m
    soleTopRadiusM: 0.066, // m
    soleBottomRadiusM: 0.07, // m
    soleHeightM: 0.024, // m
    soleSegs: 14, // segments
    soleScaleX: 1.4, // scale
    soleOffsetXM: 0.04, // m
    soleOffsetYM: -0.088, // m
  },
} as const;

/** Shared badminton racket geometry dimensions attached to `hand_R`. */
export const RACKET_MODEL_DIM = {
  gripLengthM: 0.13, // m
  gripTopRadiusM: 0.015, // m
  gripBottomRadiusM: 0.017, // m
  gripSegs: 8, // segments
  shaftTopRadiusM: 0.007, // m
  shaftBottomRadiusM: 0.008, // m
  shaftSegs: 8, // segments
  frameUnitRadius: 0.5, // unit radius scaled by head width/height (m)
  frameTubeRadiusM: 0.032, // m
  frameRadialSegs: 6, // segments
  frameTubularSegs: 18, // segments
  stringUnitRadius: 0.5, // unit radius scaled by head width/height (m)
  stringSegs: 18, // segments
  stringScaleRatio: 0.94, // ratio
  stringOpacityTextured: 0.85, // opacity
  stringOpacityFallback: 0.35, // opacity
} as const;

/** Procedural `CanvasTexture` dimensions and layout metrics used by `toonMaterial.ts`. */
export const CHARACTER_TEXTURE_DIM = {
  gradient: { widthPx: 2, heightPx: 1, shadeTone: 176, litTone: 255, alpha: 255 }, // texel RGBA
  strings: { sizePx: 128, lineWidthPx: 3, gridDivisions: 8 }, // px / count
  jersey: {
    widthPx: 512, heightPx: 256, sideStripeWidthPx: 8, // px
    sideStripeTopRatio: 0.2, sideStripeHeightRatio: 0.65, frontURatio: 0.25, backURatio: 0.75, // ratio
    collarLineWidthPx: 6, vCollarHalfWidthPx: 30, vCollarTopYPx: 8, vCollarBottomYPx: 50, // px
    backCollarYPx: 6, backCollarRadiusPx: 28, backCollarStartRad: 0.15 * Math.PI, backCollarEndRad: 0.85 * Math.PI, // px / rad
    frontNumSizePx: 72, frontNumYRatio: 0.56, backNameSizePx: 28, backNameYRatio: 0.28, // px / ratio
    backNumSizePx: 68, backNumYRatio: 0.61, // px / ratio
  },
  head: {
    widthPx: 512, heightPx: 256, seamLineWidthPx: 3, seamDashPx: 7, seamInsetPx: 2, // px
    frontURatio: 0.5, minhEyeOffsetXPx: 38, lanEyeOffsetXPx: 34, eyeYRatio: 0.48, // ratio / px
    cheekExtraOffsetXPx: 20, cheekYRatio: 0.59, cheekRadiusXPx: 18, cheekRadiusYPx: 11, // px / ratio
    eyeRadiusXPx: 10, eyeRadiusYPx: 13, glintOffsetXPx: 3, glintOffsetYPx: 4, glintRadiusPx: 3.5, // px
    lanNoseYRatio: 0.56, lanNoseRadiusXPx: 8, lanNoseRadiusYPx: 5.5, // ratio / px
    lanMouthLineWidthPx: 3, lanMouthTopYRatio: 0.585, lanMouthSplitYRatio: 0.625, // px / ratio
    lanMouthCurveCtrlXPx: 8, lanMouthCurveCtrlYRatio: 0.65, lanMouthEndXPx: 14, lanMouthEndYRatio: 0.62, // px / ratio
    lanWhiskerLineWidthPx: 2, lanWhiskerStartXPx: 48, lanWhiskerEndXPx: 78, // px
    lanWhiskerTopStartYRatio: 0.55, lanWhiskerTopEndYRatio: 0.52, lanWhiskerBotStartYRatio: 0.6, lanWhiskerBotEndYRatio: 0.62, // ratio
  },
  skirt: {
    widthPx: 512, heightPx: 128, pleatCount: 16, pleatLineWidthPx: 2.5, // px / count
    pleatHeightRatio: 0.84, trimTopRatio: 0.82, trimHeightRatio: 0.14, // ratio
  },
} as const;

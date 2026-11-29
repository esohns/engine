#version 130

uniform int iFrame;
uniform vec2 iResolution;
uniform float iTime;
uniform vec4 iMouse;

// View mode: 0 = Liquid Chrome, 1 = Clay B&W, 2 = Height Map, 3 = 360 HDRI Studio
#define VIEW_MODE 0

// Geometry & Animation
#define SPEED          0.45
#define CASCADE_ANGLE -0.46
#define CAM_TILT      -0.39
#define FOLD_SCALE     1.52
#define SCALE_X        1.82
#define SCALE_Y        1.14
#define FOLD_AMP       0.70
#define WAVE_STEEP     0.69
#define FLOW_WARP      1.40
#define OVERHANG       0.38
#define S_CURVE        0.84

// Shading & Studio Lighting
#define ENV_ROT        1.40
#define EXPOSURE       0.70
#define SATIN_ROUGH    0.07
#define IRIDESCENCE    0.28
#define WARM_GOLD      1.10
#define CONTRAST_FLAGS 0.38

#define ZERO (min(iFrame, 0))

const float CA_S   = sin(CASCADE_ANGLE);
const float CA_C   = cos(CASCADE_ANGLE);
const mat2  CA_ROT = mat2(CA_C, -CA_S, CA_S, CA_C);
const float LIP_K  = 0.19 / max(0.75, FOLD_AMP * 0.75 + OVERHANG * 0.65);

mat2
rot2 (float a)
{
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c);
}

float
silkTube (float x, float steep)
{
  float s = sin(x + steep * sin(x));
  return s - 0.22 * (1.0 - s * s);
}

float
map (vec3 p)
{
  float t = iTime * SPEED;

  vec2 q = CA_ROT * (p.xy * FOLD_SCALE);
  q.x *= SCALE_X;
  q.y *= SCALE_Y;

  q.x += S_CURVE * (
        0.72 * sin(q.y * 1.15 + 0.45 + t * 0.35) +
        0.28 * cos(q.y * 2.05 - 0.70 - t * 0.25)
        );

  vec2 f1 = vec2(
        sin(q.y * 1.25 + q.x * 0.48 + 0.35 + t * 0.30),
        cos(q.x * 1.05 - q.y * 0.65 - 0.30 - t * 0.22)
        );
  vec2 w = q + FLOW_WARP * 0.52 * f1;

  vec2 f2 = vec2(
        cos(w.y * 1.70 - w.x * 0.62 + 0.75 - t * 0.18),
        sin(w.x * 1.40 + w.y * 0.78 - 0.45 + t * 0.16)
        );
  w += FLOW_WARP * 0.26 * f2;

  float zSmooth = 0.55 * tanh(p.z / 0.55);
  float leanX = OVERHANG * (
        0.85 * sin(w.y * 1.15 + w.x * 0.65 + 0.3) +
        0.40 * cos(w.x * 1.30 - w.y * 0.50)
        );
  float leanY = OVERHANG * 0.30 * cos(w.x * 1.05 + w.y * 0.82);
  w += vec2(leanX, leanY) * zSmooth;

  float ph1 = w.x * 2.65 + 0.65 * sin(w.y * 1.25 + 0.25 + t * 0.28);
  float wave1 = silkTube(ph1, WAVE_STEEP);

  float ph2 = (w.x * 1.85 + w.y * 1.35) + 0.58 * cos(w.y * 1.35 - w.x * 0.55 - t * 0.22);
  float wave2 = silkTube(ph2, WAVE_STEEP * 0.80);

  float ph3 = w.x * 5.10 + 1.25 * sin(w.y * 1.45 + w.x * 0.65 + 0.5);
  float wave3 = sin(ph3 + 0.35 * sin(ph3));

  float macro = sin(w.x * 0.95 - w.y * 0.75 + 0.45 * sin(w.y * 0.95));

  float h = (0.38 * wave1 + 0.27 * wave2 + 0.14 * wave3 + 0.24 * macro) * FOLD_AMP;
  return (p.z - h) * LIP_K;
}

vec3
calcNormal (vec3 p, float eps)
{
  vec3 n = vec3(0.0);
  for (int i = ZERO; i < 4; i++)
  {
    vec3 e = 0.57735027 * (2.0 * vec3((((i + 3) >> 1) & 1), ((i >> 1) & 1), (i & 1)) - 1.0);
    n += e * map(p + e * eps);
  }
  return normalize(n);
}

float
calcAO (vec3 p, vec3 n)
{
  const vec3 dists   = vec3(0.028, 0.090, 0.180);
  const vec3 weights = vec3(1.15,  0.72,  0.42);
  float occ = 0.0;
  for (int i = ZERO; i < 3; i++)
  {
    float h = dists[i];
    occ += max(h - map(p + n * h), 0.0) * weights[i];
  }
  return clamp(1.0 - 2.25 * occ, 0.06, 1.0);
}

float
calcSoftShadow (vec3 p, vec3 n)
{
  const vec3 lDir = normalize(vec3(0.45, 0.50, 0.74));
  float res = 1.0;
  float t = 0.04;
  for (int i = ZERO; i < 3; i++)
  {
    float h = map(p + n * 0.014 + lDir * t);
    res = min(res, 3.0 * h / t);
    t += clamp(h, 0.05, 0.22);
  }
  return clamp(res, 0.25, 1.0);
}

float
studioStrip (vec3 d, vec3 nAxis, vec3 tAxis, float width, float lenLim, float rough)
{
  float w = width + rough * 0.16;
  float comp = width / w;
  float dist = abs(dot(d, nAxis));
  float along = abs(dot(d, tAxis));
  return exp(-(dist * dist) / (w * w)) * smoothstep(lenLim, lenLim * 0.25, along) * mix(1.0, comp, 0.55);
}

mat2
getEnvRotMat ()
{
  float mouseOffset = (iMouse.x > 0.0) ? ((iMouse.x / iResolution.x) - 0.5) * 6.2831853 : 0.0;
  return rot2(ENV_ROT + mouseOffset);
}

vec3
sampleFiniteStudio (vec3 P, vec3 R, float rough, float crestMask, mat2 envRotMat)
{
  const float rad2 = 3.4 * 3.4;
  float b = dot(P, R);
  float c = dot(P, P) - rad2;
  float tHit = -b + sqrt(max(b * b - c, 0.0));
  vec3 hitDir = normalize(P + R * tHit);

  hitDir.xz = envRotMat * hitDir.xz;
  vec3 d = normalize(R);
  d.xz = envRotMat * d.xz;

  float k = 11.5 / (1.0 + rough * 2.2);

  float wCobalt   = exp(k * dot(hitDir, normalize(vec3(-0.18, -0.10, 0.98))));
  float wCyan     = exp(k * dot(hitDir, normalize(vec3( 0.45, -0.32, 0.83))));
  float wTealTop  = exp(k * dot(hitDir, normalize(vec3(-0.12,  0.65, 0.75))));
  float wGold     = exp(k * dot(hitDir, normalize(vec3( 0.52,  0.46, 0.72))));
  float wAmberLo  = exp(k * dot(hitDir, normalize(vec3( 0.05, -0.62, 0.78))));
  float wRed      = exp(k * dot(hitDir, normalize(vec3(-0.62,  0.24, 0.75))));
  float wCrimsonC = exp(k * dot(hitDir, normalize(vec3(-0.38,  0.08, 0.92))));
  float wViolet   = exp(k * dot(hitDir, normalize(vec3(-0.55, -0.52, 0.65))));

  float wSum = wCobalt + wCyan + wTealTop + wGold + wAmberLo + wRed + wCrimsonC + wViolet + 0.0001;

  const vec3 cCobalt   = vec3(0.02, 0.48, 3.45);
  const vec3 cCyan     = vec3(0.00, 2.55, 4.10);
  const vec3 cTealTop  = vec3(0.00, 2.15, 3.10);
  const vec3 cGold     = vec3(4.60, 1.55, 0.04) * WARM_GOLD;
  const vec3 cAmberLo  = vec3(4.00, 2.05, 0.06) * WARM_GOLD;
  const vec3 cRed      = vec3(4.20, 0.06, 0.14);
  const vec3 cCrimsonC = vec3(4.80, 0.10, 0.16);
  const vec3 cViolet   = vec3(0.60, 0.08, 2.95);

  vec3 col = (
        cCobalt   * wCobalt   +
        cCyan     * wCyan     +
        cTealTop  * wTealTop  +
        cGold     * wGold     +
        cAmberLo  * wAmberLo  +
        cRed      * wRed      +
        cCrimsonC * wCrimsonC +
        cViolet   * wViolet
        ) / wSum;

  float envBright = 0.28 + 1.10 * smoothstep(-0.35, 0.85, hitDir.z);
  col *= envBright;

  float pS = 1.0 / (1.0 + rough * 2.4);
  float goldPeak = pow(max(dot(hitDir, normalize(vec3( 0.50,  0.44, 0.75))), 0.0), 16.0 * pS);
  float cyanPeak = pow(max(dot(hitDir, normalize(vec3( 0.50, -0.30, 0.81))), 0.0), 14.0 * pS);
  float redPeak  = pow(max(dot(hitDir, normalize(vec3(-0.48,  0.16, 0.86))), 0.0), 14.0 * pS);
  col += vec3(7.5, 4.8, 0.65) * goldPeak * WARM_GOLD * (0.40 + 0.60 * crestMask);
  col += vec3(0.25, 3.40, 4.80) * cyanPeak * (0.45 + 0.55 * crestMask);
  col += vec3(4.80, 0.18, 0.22) * redPeak * (0.45 + 0.55 * crestMask);

  float silverBand = studioStrip(
        d,
        normalize(vec3(0.74, -0.50, -0.45)),
        normalize(vec3(0.56,  0.80, -0.20)),
        0.080, 0.86, rough
        );
  col += vec3(1.10, 1.65, 2.75) * silverBand;

  float invFw = 1.0 / (0.15 + rough * 0.16);
  float fl1 = dot(d, normalize(vec3( 0.28, -0.15, 0.95))) * invFw;
  float fl2 = dot(d, normalize(vec3(-0.44,  0.28, 0.85))) * invFw;
  col *= (1.0 - CONTRAST_FLAGS * 0.90 * exp(-fl1 * fl1));
  col *= (1.0 - CONTRAST_FLAGS * 0.82 * exp(-fl2 * fl2));

  vec3 sectorHue = normalize(col + vec3(0.25));
  vec3 glintTint1 = mix(vec3(1.0, 0.72, 0.22), sectorHue, 0.35);
  vec3 glintTint2 = mix(vec3(0.95, 0.82, 0.45), sectorHue, 0.50);
  float aaDamp = 1.0 / (1.0 + rough * 3.2);
  float gl1 = studioStrip(
        d,
        normalize(vec3( 0.84,  0.42, -0.34)),
        normalize(vec3(-0.40,  0.88,  0.25)),
        0.042, 0.85, rough
        );
  float gl2 = studioStrip(
        d,
        normalize(vec3( 0.10,  0.92, -0.38)),
        normalize(vec3( 0.95, -0.14,  0.26)),
        0.038, 0.76, rough
        );
  col += glintTint1 * 9.0 * gl1 * aaDamp * (0.55 + 0.50 * WARM_GOLD) * (0.35 + 0.65 * crestMask);
  col += glintTint2 * 7.6 * gl2 * aaDamp * (0.35 + 0.65 * crestMask);

  return col;
}

vec3
thinFilmIridescence (float ndotv, float filmThickness)
{
  float opd = filmThickness * (0.42 + 0.58 * ndotv);
  const vec3 phase = vec3(0.0, 0.33, 0.67);
  vec3 irid = 0.5 + 0.5 * cos(6.28318 * (opd * vec3(1.0, 1.15, 1.34) + phase));
  return mix(vec3(0.88), 0.40 + 1.15 * irid, 0.58);
}

float
march (vec3 ro, vec3 rd, float tMin, float tMax, int maxSteps)
{
  float t = tMin;
  float prevT = t;
  for (int i = ZERO; i < 195; i++)
  {
    if (i >= maxSteps) break;
    float d = map(ro + rd * t);
    if (d < 0.0009) {
      if (d < 0.0) {
        float a = prevT, b = t;
        for (int j = ZERO; j < 6; j++)
        {
          float m = 0.5 * (a + b);
          if (map(ro + rd * m) < 0.0) b = m;
          else a = m;
        }
        return 0.5 * (a + b);
      }
      return t;
    }
    prevT = t;
    t += d;
    if (t > tMax)
      break;
  }
  return -1.0;
}

void
getCameraRay (vec2 fc, out vec3 ro, out vec3 rd)
{
  vec2 uv = (fc - 0.5 * iResolution.xy) / min(iResolution.x, iResolution.y);
  const float yaw   = CAM_TILT;
  const float pitch = -CAM_TILT * 0.55;
  ro = vec3(sin(yaw) * 3.6, sin(pitch) * 3.6, cos(yaw) * cos(pitch) * 3.6);
  vec3 fw = normalize(-ro);
  vec3 ri = normalize(cross(fw, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(ri, fw);
  rd = normalize(fw * 2.45 + ri * (uv.x * 1.45) + up * (uv.y * 1.45));
}

vec3
acesFilm (vec3 x)
{
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

vec3
toneMap (vec3 hdr)
{
  vec3 scaled = max(hdr, vec3(0.0)) * EXPOSURE;
  vec3 aces = acesFilm(scaled);
  float lum = max(dot(scaled, vec3(0.2126, 0.7152, 0.0722)), 0.0001);
  vec3 huePreserved = scaled / (1.0 + lum * 0.68);
  vec3 col = mix(aces, clamp(huePreserved, 0.0, 1.0), 0.36);
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, 1.16);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));
  return smoothstep(vec3(-0.012), vec3(1.012), col);
}

vec3
shadeSample (vec2 fc, float extraRough, bool useHwDeriv, mat2 envRotMat, out vec3 outP, out vec3 outR)
{
  outP = vec3(0.0);
  outR = vec3(0.0, 0.0, 1.0);

#if VIEW_MODE == 3
  vec2 uv = fc / iResolution.xy;
  float phi = (uv.x - 0.5) * 6.2831853;
  float theta = (uv.y - 0.5) * 3.1415926;
  vec3 dir = vec3(cos(theta) * sin(phi), sin(theta), cos(theta) * cos(phi));
  return sampleFiniteStudio(vec3(0.0), dir, 0.04, 1.0, envRotMat);
#else
  vec3 ro, rd;
  getCameraRay(fc, ro, rd);

  const float hMax = 1.25 * FOLD_AMP + 0.10;
  float tStart = rd.z < -0.05 ? max(0.2, (hMax - ro.z) / rd.z) : 1.0;
  float tEnd   = rd.z < -0.05 ? min(10.5, (-hMax - ro.z) / rd.z + 0.9) : 10.5;

  float t1 = march(ro, rd, tStart, tEnd, 195);
  if (t1 < 0.0)
  {
#if VIEW_MODE == 1 || VIEW_MODE == 2
    return vec3(0.04);
#else
    return sampleFiniteStudio(ro, rd, 0.12, 0.5, envRotMat);
#endif
  }

  vec3 P1 = ro + rd * t1;
  vec3 N1 = calcNormal(P1, 0.0032);
  float ao1 = calcAO(P1, N1);
  outP = P1;

#if VIEW_MODE == 1
  float sh1 = calcSoftShadow(P1, N1);
  float ndotv1 = clamp(dot(N1, -rd), 0.0, 1.0);
  const vec3 kL = normalize(vec3(0.50, 0.55, 0.72));
  const vec3 fL = normalize(vec3(-0.65, -0.35, 0.68));
  float diff1 = max(dot(N1, kL), 0.0) * sh1;
  float diff2 = max(dot(N1, fL), 0.0) * 0.30;
  float spec  = pow(max(dot(N1, normalize(kL - rd)), 0.0), 28.0) * 0.32 * sh1;
  float rim   = pow(1.0 - ndotv1, 3.0) * 0.22;
  float clay  = (0.10 + 0.78 * diff1 + diff2 + rim) * ao1 + spec;
  return pow(clamp(vec3(clay), 0.0, 1.0), vec3(1.0 / 2.2));
#elif VIEW_MODE == 2
  float zNorm = clamp((P1.z / max(FOLD_AMP, 0.15)) * 0.45 + 0.5, 0.0, 1.0);
  return pow(clamp(vec3(zNorm * (0.35 + 0.65 * ao1)), 0.0, 1.0), vec3(1.0 / 2.2));
#else
  float sh1 = calcSoftShadow(P1, N1);
  float ndotv1 = clamp(dot(N1, -rd), 0.0, 1.0);
  float oneMinusNdotV1 = 1.0 - ndotv1;

  float fresnel1 = 0.18 + 0.82 * (oneMinusNdotV1 * oneMinusNdotV1 * oneMinusNdotV1);
  float crestHeight = smoothstep(-0.75 * FOLD_AMP, 0.50 * FOLD_AMP, P1.z);
  float crestMask1 = clamp(ao1 * (0.30 + 0.70 * crestHeight) * (0.45 + 0.55 * sh1), 0.0, 1.0);

  vec3 R1 = reflect(rd, N1);
  outR = R1;

  float hwCurv = useHwDeriv
      ? clamp(length(fwidth(N1)) * 1.65 + length(fwidth(R1)) * 0.75, 0.0, 0.70)
      : 0.0;
  float rough1 = clamp(SATIN_ROUGH + max(extraRough, hwCurv) + pow(oneMinusNdotV1, 2.5) * 0.44, 0.0, 0.92);

  float film1 = 1.30 + 0.45 * sin(P1.x * 0.95 - P1.y * 0.75 + P1.z * 1.10);
  vec3 irid1 = thinFilmIridescence(ndotv1, film1);

  vec3 envDirect = sampleFiniteStudio(P1, R1, rough1, crestMask1, envRotMat);

  // Smart hMax bounding-slab early-out for 2nd bounce (zero visual difference)
  float t2 = -1.0;
  vec3 bounceOrigin = P1 + N1 * 0.024;
  if (R1.z < 0.48 || bounceOrigin.z < hMax * 0.82)
  {
    float t2Max = (R1.z > 0.08) ? min(3.5, (hMax - bounceOrigin.z) / R1.z) : 3.5;
    if (t2Max > 0.02 && map(bounceOrigin) > 0.0005)
      t2 = march(bounceOrigin, R1, 0.0, t2Max, 42);
  }

  vec3 reflCol = envDirect;
  if (t2 > 0.0)
  {
    vec3 P2 = bounceOrigin + R1 * t2;
    vec3 N2 = calcNormal(P2, 0.0040);
    float ao2 = clamp(0.24 + 0.76 * smoothstep(0.06, 1.35, t2), 0.16, 1.0);
    float ndotv2 = clamp(dot(N2, -R1), 0.0, 1.0);
    vec3 R2 = reflect(R1, N2);

    float rough2 = clamp(rough1 + 0.22 + pow(1.0 - ndotv2, 2.2) * 0.36, 0.18, 0.95);
    float film2 = 1.45 + 0.40 * cos(P2.y * 1.0 + P2.x * 0.85);
    vec3 irid2 = thinFilmIridescence(ndotv2, film2);
    vec3 env2 = sampleFiniteStudio(P2, R2, rough2, 0.22 * ao2, envRotMat);

    vec3 bounceCol = env2 * mix(vec3(1.0), irid2, IRIDESCENCE * 0.75) * (0.20 + 0.80 * ao2) * 0.85;
    float fade = smoothstep(3.5, 2.0, t2);
    reflCol = mix(envDirect, bounceCol, fade);
  }

  vec3 metalTint = mix(vec3(1.0), irid1, IRIDESCENCE * (0.25 + 0.75 * pow(oneMinusNdotV1, 1.4)));
  float occ = (0.14 + 0.86 * ao1) * (0.58 + 0.42 * sh1) * (0.48 + 0.52 * crestHeight);
  vec3 col = reflCol * metalTint * occ;
  col = mix(col, envDirect * (0.32 + 0.68 * ao1), fresnel1 * 0.32);

  return max(col, vec3(0.0));
#endif
#endif
}

void
main ()
{
  mat2 envRotMat = getEnvRotMat();

#if VIEW_MODE > 0
  const vec2 dbgOffsets[2] = vec2[2](vec2(-0.25, 0.30), vec2(0.25, -0.30));
  vec3 col = vec3(0.0);
  for (int s = ZERO; s < 2; s++) {
    vec3 pTmp, rTmp;
    col += shadeSample(gl_FragCoord.xy + dbgOffsets[s], 0.0, false, envRotMat, pTmp, rTmp);
  }
  col *= 0.5;
#if VIEW_MODE == 3
  col = toneMap(col);
#endif
  gl_FragColor = vec4(col, 1.0);
#else
  vec3 p0, r0;
  vec3 c0 = shadeSample(gl_FragCoord.xy + vec2(-0.375, -0.125), 0.0, true, envRotMat, p0, r0);
  float edgeMetric = length(fwidth(p0)) * 3.8 + length(fwidth(r0)) * 1.45;
  float specAA = clamp((edgeMetric - 0.08) * 0.65, 0.0, 0.68);

  vec3 hdr;
  if (edgeMetric > 0.18)
  {
    const vec2 extraOffsets[3] = vec2[3](
        vec2( 0.375,  0.125),
        vec2( 0.125, -0.375),
        vec2(-0.125,  0.375)
        );
    hdr = c0;
    for (int s = ZERO; s < 3; s++)
    {
      vec3 pt, rt;
      hdr += shadeSample(gl_FragCoord.xy + extraOffsets[s], specAA, false, envRotMat, pt, rt);
    }
    hdr *= 0.25;
  }
  else
  {
    vec3 pt, rt;
    vec3 c1 = shadeSample(gl_FragCoord.xy + vec2(0.375, 0.125), specAA, false, envRotMat, pt, rt);
    hdr = 0.5 * (c0 + c1);
  }

  // For Buffer A (HDR output for Bloom + FXAA Image pass), replace with: fragColor = vec4(hdr, 1.0);
  gl_FragColor = vec4(toneMap(hdr), 1.0);
#endif
}

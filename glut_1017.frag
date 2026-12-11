#version 130

uniform vec2 iResolution;
uniform float iTime;

#define N(a) mat2(cos(a + vec4(0, 33, 11, 0)))

void
main ()
{
  vec4 o = vec4(0., 0., 0., 1.);
  vec2 C = gl_FragCoord.xy;

  float i = 0.0, g = 0.0, e = 0.0, R = 0.0, r = 0.0, s = 0.0, t = iTime;
  vec3 p, v, d = vec3(iResolution.xy, iResolution.y);
  d = normalize(vec3(C - .5 * d.xy, d.y));
  d.xy *= N(sin(t));
  d.yz *= N(cos(t * .4) * .15);
  d.xz *= N(-sin(t * .3) * .2);
  for (
    o = vec4(i = g = 0.);
    p = d * g,
    p.z += t,
    e = 2.5 - length(p.xy += vec2(
        cos(t * .5) + sin(t * .3) - sin(p.z * .3),
        sin(t * .5) + cos(t * .2) - cos(p.z * .2))),
    i++ < 80.;
    g += e = abs(e) * .6 + .003,
    v = .5 * exp(-sin(vec3(4, 5, 1) + 4. / r)),
    s = 1. - abs(dot(p.xy, d.xy)) / length(p.xy),
    s *= s * s * exp(-g * .3),
    v = mix(v, vec3(.6, .85, 1), s * .8),
    o.rgb += (exp(-e * 9.) * (1. + s) / 70. + exp(-R * 3e2) / 40.) * v
              + exp(-e * 6e2) / vec3(3, 6, 12) / 1e2
  )
  {
    v = vec3(
        p.xy * N(sin(t))
            + .35 * vec2(sin(p.z * .5 + t * .3), cos(p.z * .4 + t * .2)),
        p.z * .5);
    for (float s = 0.0; s++ < 4.0;)
        v += sin(v.yzx * s * .6 + t * .5) * .6 / s;
    r = R = length(v.xy);
    s = atan(v.x, v.y) - t;
    v = vec3(log(R) + s * .3183 - t, sin(5. * s) * .5, v.y / R + p.z * .3) + .5;
    for (int j = 0; j++ < 9; v /= s)
      R *= s = dot(v -= round(v), v) + .25;
    e = max(e, -R * 8.);
  }
  o = max(o - log(1. + abs(e)) * .3, 0.);
  gl_FragColor = o;
}

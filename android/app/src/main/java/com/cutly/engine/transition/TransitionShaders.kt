package com.cutly.engine.transition

/**
 * GLSL for [TransitionEffect]. uNew = this clip's frame, uPrev = the previous clip's frozen last
 * frame (a bitmap, so V is flipped and cropped by uPrevCrop). uP = progress 0..1, uT = seconds.
 * Pixels outside the picture are mirrored, so moving / rotating frames never show black edges.
 */
internal object TransitionShaders {

    const val VERTEX = """
        attribute vec4 aFramePosition;
        varying vec2 vUv;
        void main() {
          gl_Position = aFramePosition;
          vUv = aFramePosition.xy * 0.5 + 0.5;
        }
    """

    const val COPY = """
        precision mediump float;
        uniform sampler2D uNew;
        varying vec2 vUv;
        void main() { gl_FragColor = texture2D(uNew, vUv); }
    """

    private const val HEADER = """
        #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
        #else
        precision mediump float;
        #endif
        uniform sampler2D uNew;
        uniform sampler2D uPrev;
        uniform vec4 uPrevCrop;
        uniform float uP;
        uniform float uT;
        uniform vec2 uRes;
        uniform vec4 uColor;
        uniform vec2 uDir;
        uniform float uSeed;
        varying vec2 vUv;
        const float PI = 3.14159265;
        vec2 mirror(vec2 uv) { return 1.0 - abs(1.0 - mod(uv, 2.0)); }
        vec3 B(vec2 uv) { return texture2D(uNew, mirror(uv)).rgb; }
        vec3 A(vec2 uv) {
          uv = mirror(uv);
          vec2 t = uPrevCrop.xy + vec2(uv.x, 1.0 - uv.y) * uPrevCrop.zw;
          if (t.x < 0.0 || t.x > 1.0 || t.y < 0.0 || t.y > 1.0) return vec3(0.0);
          return texture2D(uPrev, t).rgb;
        }
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed * 0.137) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float ease(float t) { t = clamp(t, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
        vec3 screen(vec3 a, vec3 b) { return 1.0 - (1.0 - a) * (1.0 - b); }
    """

    private val BODIES = mapOf(
        // Old picture burns to the flash colour fast, then the new one comes out of it.
        "flash" to """
            void main() {
              float p = uP;
              vec3 c = p < 0.35 ? mix(A(vUv), uColor.rgb, ease(p / 0.35)) : mix(uColor.rgb, B(vUv), ease((p - 0.35) / 0.65));
              gl_FragColor = vec4(c, 1.0);
            }
        """,
        // Rows tear sideways, blocks jump, RGB split + scanlines; rows flip to the new clip at random.
        "glitch" to """
            void main() {
              float p = uP;
              float k = sin(p * PI);
              float f = floor(uT * 30.0);
              vec2 uv = vUv;
              float row = floor(uv.y * 28.0);
              if (hash(vec2(row, f)) > 0.5) uv.x += (hash(vec2(f, row)) - 0.5) * 0.22 * k;
              vec2 blk = floor(uv * vec2(5.0, 11.0));
              if (hash(blk + f) > 1.0 - 0.3 * k) uv += (vec2(hash(blk * 1.7 + f), hash(blk * 2.3 + f)) - 0.5) * vec2(0.18, 0.05);
              float off = 0.025 * k;
              bool showNew = hash(vec2(row * 0.37 + 3.0, f)) < ease(p * 1.2 - 0.1);
              vec3 c = showNew
                ? vec3(B(uv + vec2(off, 0.0)).r, B(uv).g, B(uv - vec2(off, 0.0)).b)
                : vec3(A(uv + vec2(off, 0.0)).r, A(uv).g, A(uv - vec2(off, 0.0)).b);
              c *= 0.9 + 0.1 * sin(vUv.y * uRes.y * 1.4);
              c += (hash(vUv * uRes + f) - 0.5) * 0.14 * k;
              if (hash(vec2(f, 7.0)) > 0.8) c = mix(c, vec3(c.g, c.b, c.r), 0.5 * k);
              gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
            }
        """,
        // Fast swipe: the old picture shoots out along uDir with motion blur, the new one lands.
        "whip" to """
            void main() {
              float p = uP;
              float k = sin(p * PI);
              vec3 s = vec3(0.0);
              for (int i = 0; i < 16; i++) {
                float f = (float(i) / 15.0 - 0.5) * 0.45 * k;
                if (p < 0.5) { float e = p * 2.0; e = e * e; s += A(vUv + uDir * (e + f)); }
                else { float e = 1.0 - (p - 0.5) * 2.0; e = e * e; s += B(vUv - uDir * (e - f)); }
              }
              gl_FragColor = vec4(s / 16.0, 1.0);
            }
        """,
        // Punch-in with radial blur into the old picture, then the new one settles from big to normal.
        "zoomBlur" to """
            void main() {
              float p = uP;
              float k = sin(p * PI);
              float z = p < 0.5 ? 1.0 + 2.0 * (p * 2.0) * (p * 2.0) : 1.0 + 2.0 * pow(1.0 - (p - 0.5) * 2.0, 2.0);
              vec3 s = vec3(0.0);
              for (int i = 0; i < 16; i++) {
                float f = 1.0 - float(i) / 15.0 * 0.3 * k;
                vec2 uv = 0.5 + (vUv - 0.5) / z * f;
                s += p < 0.5 ? A(uv) : B(uv);
              }
              gl_FragColor = vec4(s / 16.0, 1.0);
            }
        """,
        // Spins out with rotational blur and zoom, the new picture spins in.
        "spin" to """
            void main() {
              float p = uP;
              float k = sin(p * PI);
              float ang = p < 0.5 ? ease(p * 2.0) * PI : -(1.0 - ease((p - 0.5) * 2.0)) * PI;
              float aspect = uRes.x / uRes.y;
              float zoom = 1.0 + 0.8 * k;
              vec3 s = vec3(0.0);
              for (int i = 0; i < 14; i++) {
                float a = ang + (float(i) / 13.0 - 0.5) * 0.7 * k;
                vec2 q = vUv - 0.5; q.x *= aspect;
                q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
                q.x /= aspect; q = q / zoom + 0.5;
                s += p < 0.5 ? A(q) : B(q);
              }
              gl_FragColor = vec4(s / 14.0, 1.0);
            }
        """,
        // Soft cross-fade washed with warm moving light (screen blend) and a bright peak.
        "lightLeak" to """
            void main() {
              float p = uP;
              float k = sin(p * PI);
              vec3 base = mix(A(vUv), B(vUv), ease((p - 0.3) / 0.4));
              vec2 q = vUv; q.x *= uRes.x / uRes.y;
              float r = uRes.x / uRes.y;
              float l1 = 1.0 - smoothstep(0.0, 0.85, length(q - vec2((-0.3 + 1.6 * p) * r, 0.75 - 0.35 * p)));
              float l2 = 1.0 - smoothstep(0.0, 0.65, length(q - vec2((1.2 - 1.3 * p) * r, 0.15 + 0.45 * p)));
              float l3 = 1.0 - smoothstep(0.0, 1.2, abs(q.x - (0.2 + 0.6 * p) * r + (q.y - 0.5) * 0.6));
              vec3 leak = uColor.rgb * l1 * 1.2 + vec3(1.0, 0.35, 0.18) * l2 + vec3(1.0, 0.85, 0.6) * l3 * 0.5;
              vec3 c = screen(base, clamp(leak * k * 1.4, 0.0, 1.0));
              c = mix(c, vec3(1.0, 0.94, 0.85), k * k * 0.3);
              gl_FragColor = vec4(c, 1.0);
            }
        """,
        // A noisy burn front eats the old picture from a corner: charred edge, glowing rim, flicker.
        "filmBurn" to """
            void main() {
              float p = uP;
              float n = noise(vUv * 4.0 + uSeed) * 0.6 + noise(vUv * 9.0 + 3.0) * 0.3 + noise(vUv * 23.0) * 0.1;
              float front = n * 0.6 + (1.0 - length(vUv - vec2(0.15, 0.2))) * 0.4;
              float d = front - (1.0 - p * 1.3);
              vec3 a = A(vUv);
              vec3 b = B(vUv);
              vec3 hot = mix(vec3(1.0, 0.42, 0.05), vec3(1.0, 0.96, 0.75), smoothstep(0.0, 0.05, d));
              vec3 c;
              if (d < 0.0) c = a * (1.0 - 0.65 * smoothstep(-0.09, 0.0, d)) + vec3(0.25, 0.08, 0.0) * smoothstep(-0.12, 0.0, d);
              else if (d < 0.06) c = hot;
              else c = mix(hot, b, smoothstep(0.06, 0.16, d));
              c += vec3(1.0, 0.5, 0.2) * 0.22 * sin(p * PI) * noise(vec2(uT * 9.0, 1.0));
              gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
            }
        """,
        // The old picture splits into horizontal slices that fly off left / right one after another.
        "slice" to """
            void main() {
              float n = 9.0;
              float i = floor(vUv.y * n);
              float dir = mod(i, 2.0) < 1.0 ? 1.0 : -1.0;
              float t = clamp((uP - i / n * 0.35) / 0.65, 0.0, 1.0);
              float off = t * t * t * 1.1 * dir;
              float x = vUv.x - off;
              vec3 c;
              if (x < 0.0 || x > 1.0) c = B(vUv);
              else c = A(vec2(x, vUv.y)) * (1.0 - 0.25 * t);
              gl_FragColor = vec4(c, 1.0);
            }
        """,
    )

    fun fragment(id: String): String = HEADER + (BODIES[id] ?: BODIES.getValue("flash"))

    // ---- shatter: real geometry, one triangle per glass piece ----

    const val SHARD_VERTEX = """
        attribute vec2 aPos;
        attribute vec2 aUv;
        attribute vec2 aFx;
        varying vec2 vUv;
        varying vec2 vFx;
        void main() {
          gl_Position = vec4(aPos, 0.0, 1.0);
          vUv = aUv;
          vFx = aFx;
        }
    """

    // vFx.x = alpha, vFx.y = facet brightness. uFlash = white hit at the moment of impact.
    const val SHARD_FRAGMENT = """
        precision mediump float;
        uniform sampler2D uPrev;
        uniform vec4 uPrevCrop;
        uniform float uFlash;
        varying vec2 vUv;
        varying vec2 vFx;
        void main() {
          vec2 t = uPrevCrop.xy + vec2(vUv.x, 1.0 - vUv.y) * uPrevCrop.zw;
          vec3 c = (t.x < 0.0 || t.x > 1.0 || t.y < 0.0 || t.y > 1.0) ? vec3(0.0) : texture2D(uPrev, t).rgb;
          c = mix(c * vFx.y, vec3(1.0), uFlash);
          gl_FragColor = vec4(c, vFx.x);
        }
    """
}

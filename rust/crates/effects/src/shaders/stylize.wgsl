struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) tex_coord: vec2f,
}

struct EffectUniforms {
    resolution: vec2f,
    direction: vec2f,
    scalars: vec4f,
    // x: mode, y: amount (0..1), z: seed
    basic: vec4f,
    tone: vec4f,
    finish: vec4f,
}

@group(0) @binding(0) var input_texture: texture_2d<f32>;
@group(0) @binding(1) var input_sampler: sampler;
@group(1) @binding(0) var<uniform> uniforms: EffectUniforms;

const LUMA = vec3f(0.2126, 0.7152, 0.0722);

fn hash(p: vec2f) -> f32 {
    let q = fract(p * vec2f(443.897, 441.423));
    let r = q + dot(q, q.yx + 19.19);
    return fract((r.x + r.y) * r.x);
}

fn tex(uv: vec2f) -> vec4f {
    return textureSample(input_texture, input_sampler, clamp(uv, vec2f(0.0), vec2f(1.0)));
}

fn luma_at(uv: vec2f) -> f32 {
    return dot(tex(uv).rgb, LUMA);
}

@fragment
fn fragment_main(input: VertexOutput) -> @location(0) vec4f {
    let uv = input.tex_coord;
    let mode = i32(uniforms.basic.x + 0.5);
    let amount = clamp(uniforms.basic.y, 0.0, 1.0);
    let base = tex(uv);

    // 0: pixelate
    if (mode == 0) {
        let size = mix(1.0, 64.0, amount * amount);
        let cell = floor(uv * uniforms.resolution / size);
        return tex((cell + 0.5) * size / uniforms.resolution);
    }

    // 1: RGB split (chromatic aberration)
    if (mode == 1) {
        let offset = vec2f(amount * 0.025, 0.0);
        let r = tex(uv + offset);
        let b = tex(uv - offset);
        return vec4f(r.r, base.g, b.b, max(base.a, max(r.a, b.a)));
    }

    // 2: mirror left to right, 3: mirror top to bottom
    if (mode == 2) {
        return tex(vec2f(select(uv.x, 1.0 - uv.x, uv.x > 0.5), uv.y));
    }
    if (mode == 3) {
        return tex(vec2f(uv.x, select(uv.y, 1.0 - uv.y, uv.y > 0.5)));
    }

    // 4: invert
    if (mode == 4) {
        return vec4f(mix(base.rgb, vec3f(1.0) - base.rgb, amount), base.a);
    }

    // 5: glitch, slices that slide sideways with a colour split
    if (mode == 5) {
        let band = floor(uv.y * 24.0);
        let h = hash(vec2f(band, uniforms.basic.z));
        let slide = select(0.0, (h - 0.7) * amount * 0.35, h > 0.7);
        let split = amount * 0.012;
        let shifted = uv + vec2f(slide, 0.0);
        let r = tex(shifted + vec2f(split, 0.0));
        let g = tex(shifted);
        let b = tex(shifted - vec2f(split, 0.0));
        return vec4f(r.r, g.g, b.b, g.a);
    }

    // 6: wave
    if (mode == 6) {
        let wobble = sin(uv.y * 40.0 + uniforms.basic.z) * 0.012 * amount;
        return tex(uv + vec2f(wobble, 0.0));
    }

    // 7: posterise
    if (mode == 7) {
        let levels = mix(32.0, 3.0, amount);
        return vec4f(floor(base.rgb * levels + 0.5) / levels, base.a);
    }

    // 8: sketch outline (Sobel on luma)
    if (mode == 8) {
        let t = vec2f(1.0, 1.0) / uniforms.resolution;
        let tl = luma_at(uv + vec2f(-t.x, -t.y));
        let tc = luma_at(uv + vec2f(0.0, -t.y));
        let tr = luma_at(uv + vec2f(t.x, -t.y));
        let ml = luma_at(uv + vec2f(-t.x, 0.0));
        let mr = luma_at(uv + vec2f(t.x, 0.0));
        let bl = luma_at(uv + vec2f(-t.x, t.y));
        let bc = luma_at(uv + vec2f(0.0, t.y));
        let br = luma_at(uv + vec2f(t.x, t.y));
        let gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
        let gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
        let edge = clamp(length(vec2f(gx, gy)) * 2.5, 0.0, 1.0);
        let sketch = vec3f(1.0 - edge);
        return vec4f(mix(base.rgb, sketch, amount), base.a);
    }

    // 9: zoom blur toward the centre
    if (mode == 9) {
        var sum = vec4f(0.0);
        let strength = amount * 0.12;
        for (var i = 0; i < 12; i = i + 1) {
            let t = f32(i) / 11.0;
            sum = sum + tex(vec2f(0.5) + (uv - vec2f(0.5)) * (1.0 - strength * t));
        }
        return sum / 12.0;
    }

    return base;
}

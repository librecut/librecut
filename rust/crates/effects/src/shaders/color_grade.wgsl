struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) tex_coord: vec2f,
}

struct EffectUniforms {
    resolution: vec2f,
    direction: vec2f,
    scalars: vec4f,
    // x: brightness, y: contrast, z: saturation, w: hue (degrees)
    basic: vec4f,
    // x: temperature, y: tint, z: fade, w: sharpen
    tone: vec4f,
    // x: vignette, y: grain, z: grain seed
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

fn rotate_hue(color: vec3f, degrees: f32) -> vec3f {
    let angle = radians(degrees);
    let c = cos(angle);
    let s = sin(angle);
    // Rotation about the grey axis in YIQ space.
    let to_yiq = mat3x3f(
        vec3f(0.299, 0.596, 0.211),
        vec3f(0.587, -0.274, -0.523),
        vec3f(0.114, -0.322, 0.312),
    );
    let to_rgb = mat3x3f(
        vec3f(1.0, 1.0, 1.0),
        vec3f(0.956, -0.272, -1.106),
        vec3f(0.621, -0.647, 1.703),
    );
    var yiq = to_yiq * color;
    let i = yiq.y * c - yiq.z * s;
    let q = yiq.y * s + yiq.z * c;
    yiq = vec3f(yiq.x, i, q);
    return to_rgb * yiq;
}

@fragment
fn fragment_main(input: VertexOutput) -> @location(0) vec4f {
    let uv = input.tex_coord;
    let sample = textureSample(input_texture, input_sampler, uv);
    var color = sample.rgb;

    let sharpen = uniforms.tone.w;
    if (sharpen > 0.0) {
        let texel = vec2f(1.0, 1.0) / uniforms.resolution;
        let around =
            textureSample(input_texture, input_sampler, uv + vec2f(texel.x, 0.0)).rgb +
            textureSample(input_texture, input_sampler, uv - vec2f(texel.x, 0.0)).rgb +
            textureSample(input_texture, input_sampler, uv + vec2f(0.0, texel.y)).rgb +
            textureSample(input_texture, input_sampler, uv - vec2f(0.0, texel.y)).rgb;
        color = color + (color - around * 0.25) * sharpen * 2.0;
    }

    // Brightness, then contrast about mid grey.
    color = color + uniforms.basic.x;
    color = (color - 0.5) * (1.0 + uniforms.basic.y) + 0.5;

    // Saturation about luma.
    let luma = dot(color, LUMA);
    color = mix(vec3f(luma), color, 1.0 + uniforms.basic.z);

    if (uniforms.basic.w != 0.0) {
        color = rotate_hue(color, uniforms.basic.w);
    }

    // Warm/cool and green/magenta balance.
    color = color + vec3f(uniforms.tone.x * 0.1, -uniforms.tone.y * 0.06, -uniforms.tone.x * 0.1);

    // Fade lifts the blacks and softens the whites.
    color = mix(color, vec3f(0.55, 0.55, 0.58), uniforms.tone.z * 0.35);

    let vignette = uniforms.finish.x;
    if (vignette > 0.0) {
        let centered = (uv - vec2f(0.5, 0.5)) * vec2f(1.0, uniforms.resolution.y / uniforms.resolution.x);
        let distance_from_centre = length(centered) * 1.6;
        color = color * (1.0 - vignette * smoothstep(0.35, 1.05, distance_from_centre));
    }

    let grain = uniforms.finish.y;
    if (grain > 0.0) {
        let noise = hash(uv * uniforms.resolution + vec2f(uniforms.finish.z, uniforms.finish.z * 1.7)) - 0.5;
        color = color + noise * grain * 0.35;
    }

    return vec4f(clamp(color, vec3f(0.0), vec3f(1.0)), sample.a);
}

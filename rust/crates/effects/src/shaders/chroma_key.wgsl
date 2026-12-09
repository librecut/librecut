struct VertexOutput {
    @builtin(position) position: vec4f,
    @location(0) tex_coord: vec2f,
}

struct EffectUniforms {
    resolution: vec2f,
    direction: vec2f,
    scalars: vec4f,
    // xyz: key colour (0..1 RGB), w: similarity
    basic: vec4f,
    // x: smoothness, y: spill suppression
    tone: vec4f,
    finish: vec4f,
}

@group(0) @binding(0) var input_texture: texture_2d<f32>;
@group(0) @binding(1) var input_sampler: sampler;
@group(1) @binding(0) var<uniform> uniforms: EffectUniforms;

fn chroma(color: vec3f) -> vec2f {
    // Cb/Cr of BT.601: colour with brightness taken out.
    let cb = -0.168736 * color.r - 0.331264 * color.g + 0.5 * color.b;
    let cr = 0.5 * color.r - 0.418688 * color.g - 0.081312 * color.b;
    return vec2f(cb, cr);
}

@fragment
fn fragment_main(input: VertexOutput) -> @location(0) vec4f {
    let sample = textureSample(input_texture, input_sampler, input.tex_coord);
    let distance_to_key = distance(chroma(sample.rgb), chroma(uniforms.basic.xyz));
    let similarity = uniforms.basic.w;
    let smoothness = max(uniforms.tone.x, 0.0001);
    let keep = smoothstep(similarity, similarity + smoothness, distance_to_key);

    // Pull the key colour's cast out of what's left, strongest near the edge.
    var color = sample.rgb;
    let spill = uniforms.tone.y * (1.0 - keep * 0.5);
    let key_dominant = uniforms.basic.xyz;
    let key_channel = select(select(2u, 1u, key_dominant.g >= key_dominant.b), 0u, key_dominant.r >= max(key_dominant.g, key_dominant.b));
    if (key_channel == 1u) {
        color.g = mix(color.g, min(color.g, (color.r + color.b) * 0.5), spill);
    } else if (key_channel == 2u) {
        color.b = mix(color.b, min(color.b, (color.r + color.g) * 0.5), spill);
    } else {
        color.r = mix(color.r, min(color.r, (color.g + color.b) * 0.5), spill);
    }

    return vec4f(color, sample.a * keep);
}

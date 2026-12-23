/* Twenty-One: a lighter way of drawing, for phones. The same lamps, colours and pictures, but every point of the picture
   takes far fewer steps: no mirrors, one simple highlight per lamp, and shadows only where they are seen (K.shaded), from four samples instead of nine.
   It rewrites those parts of three.js r128 before anything is compiled. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const chunk = root.THREE.ShaderChunk;
  const swap = (text, from, to, put) => { const a = text.indexOf(from), b = text.indexOf(to, a); if (a < 0 || b < 0) throw new Error('not in this three.js: ' + from); return text.slice(0, a + from.length) + put + text.slice(b); };

  const LAMP = `
    struct PhysicalMaterial { vec3 diffuseColor; float specularRoughness; vec3 specularColor; };
    #define MAXIMUM_SPECULAR_COEFFICIENT 0.16
    #define DEFAULT_SPECULAR_COEFFICIENT 0.04
    void RE_Direct_Physical( const in IncidentLight lamp, const in GeometricContext g, const in PhysicalMaterial m, inout ReflectedLight sum ) {
      float nl = saturate( dot( g.normal, lamp.direction ) ), nv = saturate( dot( g.normal, g.viewDir ) ), nh = saturate( dot( g.normal, normalize( lamp.direction + g.viewDir ) ) );
      float a = m.specularRoughness * m.specularRoughness, d = nh * nh * ( a * a - 1.0 ) + 1.0;
      vec3 light = nl * lamp.color;
      sum.directDiffuse += light * m.diffuseColor;
      sum.directSpecular += light * m.specularColor * ( a * a * 0.5 / ( d * d * mix( 2.0 * nl * nv, nl + nv, a ) + 0.0001 ) );
    }
    void RE_IndirectDiffuse_Physical( const in vec3 light, const in GeometricContext g, const in PhysicalMaterial m, inout ReflectedLight sum ) { sum.indirectDiffuse += light * RECIPROCAL_PI * m.diffuseColor; }
    #define RE_Direct RE_Direct_Physical
    #define RE_IndirectDiffuse RE_IndirectDiffuse_Physical
  `;
  const SHADOW = `
      vec2 size = 1.0 / shadowMapSize, at = shadowCoord.xy * shadowMapSize - 0.5, f = fract( at ), uv = ( at - f + 0.5 ) * size;
      shadow = mix( mix( texture2DCompare( shadowMap, uv, shadowCoord.z ), texture2DCompare( shadowMap, uv + vec2( size.x, 0.0 ), shadowCoord.z ), f.x ),
        mix( texture2DCompare( shadowMap, uv + vec2( 0.0, size.y ), shadowCoord.z ), texture2DCompare( shadowMap, uv + size, shadowCoord.z ), f.x ), f.y );
    `;

  LL.Plain = {
    on() {
      chunk.lights_physical_pars_fragment = LAMP;
      chunk.lights_fragment_begin = chunk.lights_fragment_begin.split('#if defined( USE_SHADOWMAP ) && (').join('#if defined( USE_SHADOWMAP ) && defined( SHADED ) && (');
      chunk.shadowmask_pars_fragment = 'float getShadowMask() { return 1.0; }';
      chunk.shadowmap_pars_fragment = swap(chunk.shadowmap_pars_fragment, '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', '#elif defined( SHADOWMAP_TYPE_VSM )', SHADOW);
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

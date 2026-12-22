// The room template: identical through MCP, the REST API and the art-sheet PDF.
export const template = {
  footprint: { shape: 'square', size_m: 16, clear_edge_m: 1, local_range: [-7, 7] },
  view: { projection: 'isometric 2:1 (floor edges run 2 px across for 1 px up)', light: 'upper left' },
  palette: { canvas: '#10151D', outline: '#F4F1E9', signs: '#F2C06B', screens: '#72C6BD', shadows: '#566675' },
  floors: ['oak', 'walnut', 'marble', 'terrazzo', 'concrete', 'pavers', 'planks', 'cobble', 'grass'],
  walls: ['none', 'glass', 'tile', 'wood', 'concrete'],
  props: ['screen', 'play_sign', 'on_air_sign', 'neon_sign', 'camera', 'desk', 'office_chair', 'laptop',
    'desk_lamp', 'sofa', 'sofa_large', 'lounge_chair', 'coffee_table', 'ottoman', 'side_table',
    'bar_stool', 'round_table', 'plant', 'plant_large', 'coffee_cart', 'bench', 'barrel', 'crate',
    'lantern', 'street_lamp', 'logo_stand'],
  icons: ['layers', 'rocket', 'camera', 'dumbbell', 'tiles', 'stopwatch', 'easel', 'phone', 'laptop', 'column',
    'spark', 'chat', 'bag', 'music', 'book', 'leaf', 'code', 'heart'],
  profile_fields: {
    story: 'text, up to 1200', audience: 'text, up to 200', problem: 'text, up to 300', price: 'text, up to 80', location: 'text, up to 80',
    traction: 'a user or sales count, up to 80', traction_date: 'date of that count, YYYY-MM-DD', featured: 'up to 4 {title, url}', contact: 'email or https:// link',
  },
  limits: { props_max: 40, text_max: 40, png_max_bytes: 4194304, png_max_px: 2048 },
  rules: [
    'Every room gets one mainframe (added automatically) — visitors open the full profile from it.',
    'Props sit inside local x,z in [-7, 7] metres; rot in degrees; scale 0.5–2.',
    "Images must be transparent PNG (RGBA or a tRNS chunk). 'art' is an isometric picture of the whole room drawn at the view above; 'logo' is a square brand mark.",
  ],
};

export default template;

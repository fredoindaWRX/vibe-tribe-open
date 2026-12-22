// Demo rooms from the brief, approved at their fixed cells.
// Runs automatically when the DB has no rooms; `node src/seed.mjs --reset` replaces the seed rooms.
import { fileURLToPath } from 'node:url';
import { db, tx } from './db.mjs';
import { ensureMember } from './members.mjs';
import { insertSeedRoom } from './rooms.mjs';

export const DEMO_OWNER = { id: 'm_demo', name: 'DollarVibeClub demo' };

const p = (type, x, z, rot = 0, scale = 1, text) => (text ? { type, x, z, rot, scale, text } : { type, x, z, rot, scale });

export const SEED_ROOMS = [
  {
    cell: { x: -1, z: -2 },
    room: {
      name: 'CoLateral', url: 'https://colateralai.com', tagline: 'A shared canvas for AI-built tools.', icon: 'layers',
      description: 'CoLateral is one big shared canvas where AI-built tools live side by side. Drop a tool in, wire it to others, and share the board.',
      colors: { primary: '#72C6BD', accent: '#F2C06B' }, floor: 'terrazzo', walls: 'glass',
      sign: 'CoLateral', screen: 'Build together on one canvas',
      props: [
        p('screen', 2.4, -5.6, 0, 1.6, 'Shared canvas'),
        p('neon_sign', -4.2, -4.4, 0, 1, 'CoLateral'),
        p('round_table', 0, 0, 0, 1.2),
        p('laptop', 0.4, 0.3, 0, 0.8),
        p('office_chair', -1.6, 1, 200),
        p('office_chair', 1.6, 1, 160),
        p('desk', 4.6, -2.4, 270),
        p('laptop', 4.3, -2.4, 270, 0.8),
        p('office_chair', 3.6, -2.4, 270),
        p('sofa', -4.0, 2.6, 90),
        p('plant_large', -4.4, 4.4),
      ],
    },
  },
  {
    cell: { x: 0, z: -2 },
    room: {
      name: 'breezedeploy', url: 'https://breezedeploy.dev', tagline: 'Deploy a web app from a chat command.', icon: 'rocket',
      description: 'Type a chat command, get a live web app. breezedeploy handles the build, hosting and URL so you can keep talking.',
      colors: { primary: '#F2C06B', accent: '#72C6BD' }, floor: 'concrete', walls: 'glass',
      sign: 'breezedeploy', screen: 'Deploy from chat',
      props: [
        p('screen', -2.5, -5.5, 0, 1.5, '/deploy my-app'),
        p('screen', 2.5, -5.5, 0, 1.5, 'Live in 12 s'),
        p('neon_sign', 4.0, -4.4, 0, 1.2, 'SHIP IT'),
        p('desk', 1.2, -2.5, 0, 1.2),
        p('laptop', 0.6, -2.5, 0, 0.8),
        p('office_chair', 0.6, -1.0, 180),
        p('office_chair', 1.8, -1.0, 180),
        p('round_table', -2.4, 2.6, 0, 1.1),
        p('bar_stool', -3.7, 2.6, 0),
        p('bar_stool', -1.1, 2.6, 0),
        p('crate', 4.0, 2.6, 15),
      ],
    },
  },
  {
    cell: { x: -2, z: 0 },
    room: {
      name: 'TOMMYYIPXYZ', url: 'https://www.youtube.com/@TOMMYYIPXYZ', tagline: 'Watch Tommy build with AI live on YouTube.', icon: 'camera',
      description: 'A live studio. Tommy builds real projects with AI tools on stream, mistakes and all, and talks through every step.',
      colors: { primary: '#E5484D', accent: '#F4F1E9' }, floor: 'planks', walls: 'wood',
      sign: 'TOMMYYIPXYZ', screen: 'LIVE: building with AI',
      props: [
        p('on_air_sign', -2.2, -5.4, 0, 1.2, 'ON AIR'),
        p('screen', 2.3, -5.5, 0, 1.6, 'LIVE: building with AI'),
        p('play_sign', 4.4, -4.4, 0, 1, 'Subscribe'),
        p('desk', 0, -2.5, 0, 1.2),
        p('laptop', 0.4, -2.4, 0, 0.8),
        p('office_chair', 0, -1.0, 180),
        p('desk_lamp', 1.0, -2.8, 0, 0.8),
        p('camera', 0, 2.5, 180, 1.1),
        p('camera', -3.6, 1.6, 140),
        p('camera', 3.4, -1.0, 225),
        p('sofa', 4.2, 3.6, 270),
      ],
    },
  },
  {
    cell: { x: 1, z: -1 },
    room: {
      name: 'VITAL', url: 'https://vital-web-sigma.vercel.app', tagline: 'Track workouts, food and water together.', icon: 'dumbbell',
      description: 'VITAL keeps workouts, meals and water in one log so you can see how they affect each other day to day.',
      colors: { primary: '#6FCF7F', accent: '#72C6BD' }, floor: 'pavers', walls: 'tile',
      sign: 'VITAL', screen: 'Today: 3 of 8 glasses',
      props: [
        p('screen', -2.5, -5.5, 0, 1.5, 'Today: 3 of 8 glasses'),
        p('neon_sign', -4.4, -4.2, 0, 1, 'VITAL'),
        p('bench', -3.4, 2.6, 90, 1.1),
        p('bench', 3.4, 2.6, 90, 1.1),
        p('coffee_cart', 4.8, -3.2, 270, 1, 'Water + smoothies'),
        p('bar_stool', 3.4, -1.6, 0),
        p('bar_stool', 3.4, -4.8, 0),
        p('desk', 1.6, -3.2, 0, 1.2),
        p('laptop', 1.0, -3.0, 0, 0.8),
        p('office_chair', 1.6, -1.6, 180),
        p('desk_lamp', 2.2, -3.6, 0, 0.8),
      ],
    },
  },
  {
    cell: { x: 0, z: 1 },
    room: {
      name: 'DollarVibeClub', url: 'https://dollarvibeclub.com', tagline: 'A virtual square for the Vibe Club community.', icon: 'tiles',
      description: 'The home square of the Vibe Club: members meet here, show what they built, and find their next collaborator.',
      colors: { primary: '#F2C06B', accent: '#B98CF2' }, floor: 'cobble', walls: 'none',
      sign: 'DollarVibeClub', screen: 'Welcome to the square',
      props: [
        p('neon_sign', -2.2, -5.4, 0, 1.3, 'Vibe Club'),
        p('screen', 2.8, -5.4, 0, 1.4, 'Welcome to the square'),
        p('logo_stand', 4.6, -3.4, 0, 1.1),
        p('round_table', 0, 2, 0, 1.1),
        p('bar_stool', -1.3, 2, 0),
        p('bar_stool', 1.3, 2, 0),
        p('round_table', 1.6, -1.2, 0, 1.0),
        p('bar_stool', 0.3, -1.2, 0),
        p('bench', -4.6, 2.8, 90),
        p('street_lamp', -4.2, 4.4),
        p('plant_large', -4.8, -1.8),
      ],
    },
  },
  {
    cell: { x: -1, z: 1 },
    room: {
      name: 'B2G Pomodoro', url: 'https://b2gpomodoro.me', tagline: 'A focus timer set in painted scenery.', icon: 'stopwatch',
      description: 'A pomodoro timer that runs over calm painted scenes. Work for 25 minutes, rest for 5, and watch the light change.',
      colors: { primary: '#E8836B', accent: '#9CC98A' }, floor: 'grass', walls: 'wood',
      sign: 'B2G Pomodoro', screen: '25:00 focus',
      props: [
        p('screen', 2.5, -5.5, 0, 1.4, '25:00 focus'),
        p('neon_sign', -1.8, -5.6, 0, 0.9, 'Focus'),
        p('desk', 1.8, -1.8, 20, 1),
        p('laptop', 1.6, -1.8, 20, 0.8),
        p('desk_lamp', 2.7, -2.4, 0, 0.8),
        p('office_chair', 1.8, -0.4, 180),
        p('lounge_chair', 3.5, 2, 230),
        p('ottoman', 4.5, 3.5, 0, 0.8),
        p('lounge_chair', -3.4, 2.8, 130),
        p('plant_large', -4.6, 4.0),
        p('lantern', 2.6, -0.9, 0, 0.8),
      ],
    },
  },
  {
    cell: { x: 1, z: 0 },
    room: {
      name: 'NovaFront', url: 'https://novafront.cc', tagline: 'Portfolio sites and bookings for freelancers.', icon: 'easel',
      description: 'NovaFront gives freelancers a clean portfolio site with bookings built in, so clients can see the work and book a slot.',
      colors: { primary: '#8FB6FF', accent: '#F2C06B' }, floor: 'walnut', walls: 'concrete',
      sign: 'NovaFront', screen: 'Book a slot: Tue 10:00',
      props: [
        p('screen', 2.5, -5.5, 0, 1.5, 'Book a slot: Tue 10:00'),
        p('neon_sign', -3.0, -5.2, 0, 1, 'NovaFront'),
        p('logo_stand', -4.6, -2.6, 90),
        p('sofa', -3.0, 3.5, 90),
        p('coffee_table', -1.0, 3.5, 0, 0.9),
        p('lounge_chair', 2.4, 4.2, 330),
        p('desk', 4.0, -2.0, 270),
        p('laptop', 3.8, -2.0, 270, 0.8),
        p('desk_lamp', 4.3, -3.2, 0, 0.8),
        p('office_chair', 2.9, -2.0, 90),
        p('plant_large', -5.0, 2.4),
      ],
    },
  },
  {
    cell: { x: -2, z: -1 },
    room: {
      name: 'Hey Quad', url: 'https://heyquad.com', tagline: 'Business phones with an AI receptionist.', icon: 'phone',
      description: 'Hey Quad answers your business line with an AI receptionist that books, routes and takes messages around the clock.',
      colors: { primary: '#72C6BD', accent: '#F4F1E9' }, floor: 'marble', walls: 'glass',
      sign: 'Hey Quad', screen: 'Calls answered: 1,284',
      props: [
        p('screen', 2.5, -5.5, 0, 1.5, 'Calls answered: 1,284'),
        p('screen', -1.6, -5.5, 0, 1.2, 'Live: 3 calls ringing'),
        p('neon_sign', -4.4, -4.2, 0, 1, 'Hey Quad'),
        p('desk', 0, -1.5, 0, 1.4, 'Reception'),
        p('laptop', 0.6, -1.5, 0, 0.8),
        p('desk_lamp', -1.0, -1.7, 0, 0.8),
        p('office_chair', 0, -0.2, 180),
        p('desk', 3.2, -1.2, 0, 1),
        p('laptop', 3.0, -1.2, 0, 0.8),
        p('sofa_large', -4.0, 4.0, 90),
        p('lounge_chair', 3.8, 4.0, 300),
      ],
    },
  },
  {
    cell: { x: -1, z: 2 },
    room: {
      name: 'YipLabs.be', url: 'https://yiplabs.be', tagline: 'Hunter builds custom WordPress websites.', icon: 'laptop',
      description: 'YipLabs is Hunter\'s studio for custom WordPress sites: themes built from scratch, fast pages and plain handover docs.',
      colors: { primary: '#5DA9E9', accent: '#F2C06B' }, floor: 'oak', walls: 'wood',
      sign: 'YipLabs.be', screen: 'Theme build: 92% done',
      props: [
        p('screen', -2.5, -5.6, 0, 1.4, 'Theme build: 92% done'),
        p('neon_sign', 3.0, -5.2, 0, 1, 'YipLabs'),
        p('desk', 0.8, -2.0, 0),
        p('laptop', 0.8, -2.0, 0, 0.8),
        p('office_chair', 0.8, -0.6, 180),
        p('desk', 3.2, -2.0, 0),
        p('laptop', 3.2, -2.0, 0, 0.8),
        p('office_chair', 3.2, -0.6, 180),
        p('desk', -3.2, 2.4, 90),
        p('laptop', -3.4, 2.3, 90, 0.8),
        p('office_chair', -2.1, 2.4, 270),
      ],
    },
  },
  {
    cell: { x: 1, z: -2 },
    room: {
      name: 'Vestige', url: 'https://learnvestige.app', tagline: 'Read or hear stories of history and myth.', icon: 'column',
      description: 'Vestige tells stories from history and myth that you can read or listen to, a few minutes at a time.',
      colors: { primary: '#D9B26F', accent: '#566675' }, floor: 'marble', walls: 'concrete',
      sign: 'Vestige', screen: 'Now: The Fall of Troy',
      props: [
        p('screen', -2.5, -5.6, 0, 1.4, 'Now: The Fall of Troy'),
        p('neon_sign', 2.8, -5.4, 0, 0.9, 'Vestige'),
        p('lounge_chair', -3.0, 1.8, 30),
        p('lounge_chair', 3.0, 1.8, 330),
        p('side_table', 0, 1.5, 0, 0.9),
        p('round_table', 0, -1.2, 0, 1),
        p('lantern', 0.9, -1.0, 0, 0.8),
        p('lantern', 0.9, 2.4, 0, 0.8),
        p('barrel', 4.6, -3.2, 0, 0.9),
        p('barrel', -4.4, -3.2, 0, 0.9),
        p('plant_large', -4.6, 3.4),
      ],
    },
  },
];

export function seedRooms({ reset = false } = {}) {
  return tx(() => {
    if (reset) db.prepare("DELETE FROM rooms WHERE via = 'seed'").run();
    ensureMember(DEMO_OWNER);
    let n = 0;
    for (const { cell, room } of SEED_ROOMS) {
      const taken = db.prepare('SELECT 1 FROM rooms WHERE cell_x = ? AND cell_z = ?').get(cell.x, cell.z);
      if (taken) continue;
      insertSeedRoom(DEMO_OWNER.id, room, cell);
      n++;
    }
    return n;
  });
}

export function seedIfEmpty() {
  const { c } = db.prepare('SELECT COUNT(*) AS c FROM rooms').get();
  return c === 0 ? seedRooms() : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const reset = process.argv.includes('--reset');
  const n = reset ? seedRooms({ reset: true }) : seedIfEmpty();
  console.log(`[seed] inserted ${n} demo room(s)${reset ? ' (reset)' : ''}`);
}

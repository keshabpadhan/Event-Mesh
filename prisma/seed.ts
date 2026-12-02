import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import path from 'path';

const defaultDbPath = path.resolve(process.cwd(), 'prisma', 'dev.db');
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = `file:${defaultDbPath}`;
}

export const DEMO_EVENT_ID = 'evt_bhubaneswar_2025';
export const SOA_FEST_EVENT_ID = 'evt_soa_iter_fest_2025';
export const PURI_RATH_YATRA_EVENT_ID = 'evt_puri_rath_yatra_2025';
export const DHANU_YATRA_EVENT_ID = 'evt_dhanu_yatra_bargarh_2025';
export const DEMO_PIN = '1234';

export const DEMO_ZONES = [
  { id: 'zone_gate_a', name: 'Main Gate A', type: 'GATE', capacity: 1500, lat: 20.2981, lng: 85.8221, initCount: 480 },
  { id: 'zone_gate_b', name: 'Main Gate B', type: 'GATE', capacity: 1500, lat: 20.2943, lng: 85.8225, initCount: 510 },
  { id: 'zone_stage', name: 'Main Stage', type: 'STAGE', capacity: 6000, lat: 20.2962, lng: 85.8254, initCount: 2100 },
  { id: 'zone_food', name: 'Food Court', type: 'FOOD', capacity: 800, lat: 20.2975, lng: 85.8266, initCount: 290 },
  { id: 'zone_medical', name: 'Medical Tent', type: 'MEDICAL', capacity: 60, lat: 20.2949, lng: 85.8262, initCount: 12 },
  { id: 'zone_parking', name: 'Parking P1', type: 'PARKING', capacity: 400, lat: 20.2932, lng: 85.8205, initCount: 155 },
  { id: 'zone_vip', name: 'VIP Enclosure', type: 'VIP', capacity: 300, lat: 20.2968, lng: 85.8245, initCount: 84 },
] as const;

export const SOA_FEST_ZONES = [
  { id: 'zone_soa_gate', name: 'ITER Main Gate', type: 'GATE', capacity: 1200, lat: 20.2508, lng: 85.7995, initCount: 680, band: 'NORMAL' },
  { id: 'zone_soa_concert', name: 'Amphitheatre Concert Arena', type: 'STAGE', capacity: 4000, lat: 20.2496, lng: 85.8009, initCount: 3280, band: 'WARN' },
  { id: 'zone_soa_auditorium', name: 'Bansuri Guru Auditorium', type: 'STAGE', capacity: 1000, lat: 20.2490, lng: 85.8016, initCount: 640, band: 'NORMAL' },
  { id: 'zone_soa_tech', name: 'Robotics & Tech Expo Pavilion', type: 'GENERAL', capacity: 900, lat: 20.2502, lng: 85.8014, initCount: 520, band: 'NORMAL' },
  { id: 'zone_soa_food', name: 'Campus Food & Stall Street', type: 'FOOD', capacity: 700, lat: 20.2487, lng: 85.8001, initCount: 580, band: 'WARN' },
  { id: 'zone_soa_medical', name: 'SUM First-Aid & Medical Bay', type: 'MEDICAL', capacity: 50, lat: 20.2493, lng: 85.7996, initCount: 14, band: 'NORMAL' },
  { id: 'zone_soa_parking', name: 'ITER South Parking & Shuttle Bay', type: 'PARKING', capacity: 500, lat: 20.2479, lng: 85.8005, initCount: 310, band: 'NORMAL' },
] as const;

export const PURI_RATH_YATRA_ZONES = [
  { id: 'zone_puri_temple_gate', name: 'Jagannath Temple Main Gate', type: 'GATE', capacity: 5000, lat: 19.8135, lng: 85.8313, initCount: 3200, band: 'NORMAL' },
  { id: 'zone_puri_badadanda_north', name: 'Badadanda North (Grand Road)', type: 'PROCESSION', capacity: 15000, lat: 19.8128, lng: 85.8300, initCount: 9000, band: 'WARN' },
  { id: 'zone_puri_badadanda_south', name: 'Badadanda South (Grand Road)', type: 'PROCESSION', capacity: 15000, lat: 19.8142, lng: 85.8325, initCount: 10500, band: 'WARN' },
  { id: 'zone_puri_chariot_assembly', name: 'Chariot Assembly Point', type: 'GENERAL', capacity: 3000, lat: 19.8130, lng: 85.8310, initCount: 1800, band: 'NORMAL' },
  { id: 'zone_puri_medical', name: 'First Aid & Medical Tent', type: 'MEDICAL', capacity: 80, lat: 19.8138, lng: 85.8320, initCount: 25, band: 'NORMAL' },
  { id: 'zone_puri_water', name: 'Drinking Water Station', type: 'FOOD', capacity: 400, lat: 19.8132, lng: 85.8305, initCount: 600, band: 'NORMAL' },
  { id: 'zone_puri_lost_found', name: 'Lost & Found Desk', type: 'GENERAL', capacity: 100, lat: 19.8136, lng: 85.8315, initCount: 45, band: 'NORMAL' },
  { id: 'zone_puri_vip', name: 'VIP & Dignitary Enclosure', type: 'VIP', capacity: 200, lat: 19.8133, lng: 85.8308, initCount: 120, band: 'NORMAL' },
  { id: 'zone_puri_parking', name: 'Pilgrim Parking P1', type: 'PARKING', capacity: 2000, lat: 19.8120, lng: 85.8290, initCount: 1400, band: 'WARN' },
  { id: 'zone_puri_fire', name: 'Fire Safety Post', type: 'GENERAL', capacity: 60, lat: 19.8140, lng: 85.8318, initCount: 15, band: 'NORMAL' },
] as const;

export const DEMO_USERS = [
  { id: 'usr_director', name: 'Dr. Pradeep Mohanty', phone: '+919861000001', role: 'EVENT_DIRECTOR', zoneId: null },
  { id: 'usr_operator', name: 'Kn0t', phone: '+919861000002', role: 'COMMAND_OPERATOR', zoneId: null },
  { id: 'usr_zl_gate_a', name: 'Rajesh Panda', phone: '+919861000003', role: 'ZONE_LEAD', zoneId: 'zone_gate_a' },
  { id: 'usr_zl_gate_b', name: 'Sunita Swain', phone: '+919861000004', role: 'ZONE_LEAD', zoneId: 'zone_gate_b' },
  { id: 'usr_zl_stage', name: 'Bikram Nayak', phone: '+919861000005', role: 'ZONE_LEAD', zoneId: 'zone_stage' },
  { id: 'usr_zl_food', name: 'Meera Sahoo', phone: '+919861000006', role: 'ZONE_LEAD', zoneId: 'zone_food' },
  { id: 'usr_sec_1', name: 'Deepak Jena', phone: '+919861000007', role: 'SECURITY', zoneId: 'zone_gate_b' },
  { id: 'usr_sec_2', name: 'Manoj Behera', phone: '+919861000008', role: 'SECURITY', zoneId: 'zone_stage' },
  { id: 'usr_med_1', name: 'Dr. Swati Mishra', phone: '+919861000009', role: 'MEDICAL', zoneId: null },
  { id: 'usr_vendor_1', name: 'Ramesh Tripathy', phone: '+919861000010', role: 'VENDOR_COORD', zoneId: 'zone_food' },
  { id: 'usr_vol_1', name: 'Priya Patra', phone: '+919861000011', role: 'VOLUNTEER', zoneId: 'zone_gate_a' },
  { id: 'usr_vol_2', name: 'Subham Rout', phone: '+919861000012', role: 'VOLUNTEER', zoneId: 'zone_food' },
  { id: 'usr_vol_3', name: 'Kavita Biswal', phone: '+919861000013', role: 'VOLUNTEER', zoneId: 'zone_vip' },
  { id: 'usr_auditor', name: 'Ashok Rath', phone: '+919861000014', role: 'AUDITOR', zoneId: null },
  { id: 'usr_vol_keshab', name: 'Kn0t', phone: '+919861000015', role: 'VOLUNTEER', zoneId: 'zone_soa_concert' },
] as const;

export const PURI_RATH_YATRA_USERS = [
  { id: 'usr_puri_director', name: 'Debasish Mohapatra', phone: '+919861000040', role: 'EVENT_DIRECTOR', zoneId: null },
  { id: 'usr_puri_operator', name: 'Sritam Panda', phone: '+919861000041', role: 'COMMAND_OPERATOR', zoneId: null },
  { id: 'usr_puri_zl_gate', name: 'Ananya Behera', phone: '+919861000042', role: 'ZONE_LEAD', zoneId: 'zone_puri_temple_gate' },
  { id: 'usr_puri_zl_road', name: 'Bijay Kumar Das', phone: '+919861000043', role: 'ZONE_LEAD', zoneId: 'zone_puri_badadanda_north' },
  { id: 'usr_puri_zl_parking', name: 'Tapan Rout', phone: '+919861000048', role: 'ZONE_LEAD', zoneId: 'zone_puri_parking' },
  { id: 'usr_puri_sec_1', name: 'Ranjit Sethi', phone: '+919861000044', role: 'SECURITY', zoneId: 'zone_puri_badadanda_south' },
  { id: 'usr_puri_sec_2', name: 'Dibakar Behera', phone: '+919861000049', role: 'SECURITY', zoneId: 'zone_puri_parking' },
  { id: 'usr_puri_sec_3', name: 'Prakash Mishra', phone: '+919861000050', role: 'SECURITY', zoneId: 'zone_puri_vip' },
  { id: 'usr_puri_med_1', name: 'Dr. Subhasmita Kar', phone: '+919861000045', role: 'MEDICAL', zoneId: 'zone_puri_medical' },
  { id: 'usr_puri_vol_1', name: 'Smita Rani Nayak', phone: '+919861000046', role: 'VOLUNTEER', zoneId: 'zone_puri_chariot_assembly' },
  { id: 'usr_puri_vol_2', name: 'Anita Das', phone: '+919861000051', role: 'VOLUNTEER', zoneId: 'zone_puri_lost_found' },
  { id: 'usr_puri_vol_3', name: 'Debendra Sahoo', phone: '+919861000052', role: 'VOLUNTEER', zoneId: 'zone_puri_water' },
  { id: 'usr_puri_vendor_1', name: 'Gopal Pradhan', phone: '+919861000053', role: 'VENDOR_COORD', zoneId: 'zone_puri_water' },
  { id: 'usr_puri_auditor', name: 'Manas Mishra', phone: '+919861000047', role: 'AUDITOR', zoneId: null },
] as const;

export const DHANU_YATRA_ZONES = [
  { id: 'zone_dhanu_kans_durbar', name: 'Kansa Durbar Arena (Ranihat)', type: 'STAGE', capacity: 10000, lat: 21.3332, lng: 83.6160, initCount: 8200, band: 'WARN' },
  { id: 'zone_dhanu_mathura_gate', name: 'Mathura Nagari Main Entry (Bargaon Gate)', type: 'GATE', capacity: 8000, lat: 21.3350, lng: 83.6178, initCount: 5100, band: 'NORMAL' },
  { id: 'zone_dhanu_rath_route', name: 'Kansa Rath Procession Route (Mathura Streets)', type: 'PROCESSION', capacity: 12000, lat: 21.3340, lng: 83.6185, initCount: 9800, band: 'WARN' },
  { id: 'zone_dhanu_yamuna_ghat', name: 'Yamuna Ghat (Jeera River Bed)', type: 'GENERAL', capacity: 9000, lat: 21.3302, lng: 83.6085, initCount: 7400, band: 'WARN' },
  { id: 'zone_dhanu_golak', name: 'Golak (Ambapali) Gokul Arena', type: 'STAGE', capacity: 8000, lat: 21.3305, lng: 83.5820, initCount: 4300, band: 'NORMAL' },
  { id: 'zone_dhanu_nagarpali', name: 'Nagarpali Night Stage', type: 'STAGE', capacity: 6000, lat: 21.3358, lng: 83.6152, initCount: 3600, band: 'NORMAL' },
  { id: 'zone_dhanu_medical', name: 'First Aid & Medical Post (Durbar Road)', type: 'MEDICAL', capacity: 100, lat: 21.3328, lng: 83.6170, initCount: 38, band: 'NORMAL' },
  { id: 'zone_dhanu_food', name: 'Bhoga & Food Stall Street', type: 'FOOD', capacity: 1200, lat: 21.3338, lng: 83.6192, initCount: 960, band: 'WARN' },
  { id: 'zone_dhanu_water', name: 'Drinking Water Station (Kalyani Point)', type: 'FOOD', capacity: 600, lat: 21.3320, lng: 83.6148, initCount: 380, band: 'NORMAL' },
  { id: 'zone_dhanu_lost_found', name: 'Lost & Found Desk (Mathura Chowk)', type: 'GENERAL', capacity: 150, lat: 21.3345, lng: 83.6168, initCount: 60, band: 'NORMAL' },
  { id: 'zone_dhanu_vip', name: 'VIP & Dignitary Enclosure (Durbar View)', type: 'VIP', capacity: 300, lat: 21.3330, lng: 83.6165, initCount: 210, band: 'NORMAL' },
  { id: 'zone_dhanu_parking', name: 'Bargarh Pilgrim Parking P1', type: 'PARKING', capacity: 3000, lat: 21.3312, lng: 83.6200, initCount: 2400, band: 'WARN' },
  { id: 'zone_dhanu_fire', name: 'Fire Safety Post (Durbar Perimeter)', type: 'GENERAL', capacity: 80, lat: 21.3335, lng: 83.6157, initCount: 18, band: 'NORMAL' },
] as const;

export const DHANU_YATRA_USERS = [
  { id: 'usr_dhanu_director', name: 'Prasanna Kumar Dash', phone: '+919861000060', role: 'EVENT_DIRECTOR', zoneId: null },
  { id: 'usr_dhanu_operator', name: 'Sasmita Agrawal', phone: '+919861000061', role: 'COMMAND_OPERATOR', zoneId: null },
  { id: 'usr_dhanu_zl_durbar', name: 'Jitendra Sahu', phone: '+919861000062', role: 'ZONE_LEAD', zoneId: 'zone_dhanu_kans_durbar' },
  { id: 'usr_dhanu_zl_yamuna', name: 'Gunanidhi Behera', phone: '+919861000063', role: 'ZONE_LEAD', zoneId: 'zone_dhanu_yamuna_ghat' },
  { id: 'usr_dhanu_zl_gate', name: 'Padma Charan Gartia', phone: '+919861000064', role: 'ZONE_LEAD', zoneId: 'zone_dhanu_mathura_gate' },
  { id: 'usr_dhanu_zl_parking', name: 'Debendra Meher', phone: '+919861000065', role: 'ZONE_LEAD', zoneId: 'zone_dhanu_parking' },
  { id: 'usr_dhanu_sec_1', name: 'Ranjit Barik', phone: '+919861000066', role: 'SECURITY', zoneId: 'zone_dhanu_rath_route' },
  { id: 'usr_dhanu_sec_2', name: 'Manas Bhoi', phone: '+919861000067', role: 'SECURITY', zoneId: 'zone_dhanu_parking' },
  { id: 'usr_dhanu_sec_3', name: 'Sushil Patel', phone: '+919861000068', role: 'SECURITY', zoneId: 'zone_dhanu_vip' },
  { id: 'usr_dhanu_med_1', name: 'Dr. Aliva Panigrahi', phone: '+919861000069', role: 'MEDICAL', zoneId: 'zone_dhanu_medical' },
  { id: 'usr_dhanu_vol_1', name: 'Kiran Meher', phone: '+919861000070', role: 'VOLUNTEER', zoneId: 'zone_dhanu_golak' },
  { id: 'usr_dhanu_vol_2', name: 'Sradhanjali Panda', phone: '+919861000071', role: 'VOLUNTEER', zoneId: 'zone_dhanu_lost_found' },
  { id: 'usr_dhanu_vol_3', name: 'Bibek Pradhan', phone: '+919861000072', role: 'VOLUNTEER', zoneId: 'zone_dhanu_food' },
  { id: 'usr_dhanu_vol_4', name: 'Sagar Kandi', phone: '+919861000073', role: 'VOLUNTEER', zoneId: 'zone_dhanu_nagarpali' },
  { id: 'usr_dhanu_vendor_1', name: 'Gaurishankar Sahu', phone: '+919861000074', role: 'VENDOR_COORD', zoneId: 'zone_dhanu_food' },
  { id: 'usr_dhanu_auditor', name: 'Nirupama Hota', phone: '+919861000075', role: 'AUDITOR', zoneId: null },
] as const;

export async function seedDatabase(prisma: PrismaClient): Promise<void> {
  const now = new Date();
  const startsAt = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const endsAt = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const pinHash = await bcrypt.hash(DEMO_PIN, 10);

  const existing = await prisma.event.findUnique({ where: { id: DEMO_EVENT_ID } });
  if (!existing) {
    await prisma.event.create({
      data: {
        id: DEMO_EVENT_ID,
        name: 'Bhubaneswar Cultural Festival',
        type: 'CULTURAL_FESTIVAL',
        venue: 'Kalinga Cultural Grounds, Bhubaneswar, Odisha',
        startsAt,
        endsAt,
        status: 'LIVE',
        expectedAttendance: 12000,
      },
    });

    for (const z of DEMO_ZONES) {
      await prisma.zone.create({
        data: {
          id: z.id,
          eventId: DEMO_EVENT_ID,
          name: z.name,
          type: z.type,
          capacity: z.capacity,
          lat: z.lat,
          lng: z.lng,
          currentBand: 'NORMAL',
          lastReadingAt: now,
        },
      });
    }

    for (const u of DEMO_USERS) {
      if (u.id === 'usr_vol_keshab') continue;
      await prisma.user.upsert({
        where: { phone: u.phone },
        update: { name: u.name, pinHash, failedLogins: 0, lockedUntil: null },
        create: {
          id: u.id,
          name: u.name,
          phone: u.phone,
          pinHash,
        },
      });

      await prisma.staffAssignment.create({
        data: {
          eventId: DEMO_EVENT_ID,
          userId: u.id,
          role: u.role,
          zoneId: u.zoneId,
          onDuty: true,
        },
      });
    }

    // Historical trend readings per zone for trend charts (7 points over ~28 min)
    const bbsrTrendFactors = [0.52, 0.58, 0.64, 0.70, 0.76, 0.82, 0.87];
    for (const z of DEMO_ZONES) {
      await prisma.crowdReading.createMany({
        data: bbsrTrendFactors.map((factor, idx) => ({
          zoneId: z.id,
          count: Math.max(0, Math.round(z.initCount * factor)),
          source: idx % 3 === 0 ? 'SENSOR' : idx % 2 === 0 ? 'SIMULATED' : 'MANUAL',
          suspect: false,
          recordedAt: new Date(now.getTime() - (bbsrTrendFactors.length + 1 - idx) * 4 * 60 * 1000),
          recordedBy: 'usr_operator',
        })),
      });
    }

    // Initial green crowd readings (all zones NORMAL < 80%)
    for (const z of DEMO_ZONES) {
      const prevTime = new Date(now.getTime() - 4 * 60 * 1000);
      await prisma.crowdReading.createMany({
        data: [
          {
            zoneId: z.id,
            count: Math.max(0, Math.round(z.initCount * 0.9)),
            source: 'MANUAL',
            suspect: false,
            recordedAt: prevTime,
            recordedBy: 'usr_operator',
          },
          {
            zoneId: z.id,
            count: z.initCount,
            source: 'MANUAL',
            suspect: false,
            recordedAt: now,
            recordedBy: 'usr_operator',
          },
        ],
      });
    }

    // 25 tasks across SETUP and OPERATIONS phases, including exactly 2 overdue tasks
    const overdue1 = new Date(now.getTime() - 25 * 60 * 1000);
    const overdue2 = new Date(now.getTime() - 12 * 60 * 1000);
    const futureShort = new Date(now.getTime() + 45 * 60 * 1000);
    const futureMed = new Date(now.getTime() + 90 * 60 * 1000);
    const futureLong = new Date(now.getTime() + 180 * 60 * 1000);

    const tasksData: Array<{
      zoneId: string | null;
      phase: string;
      title: string;
      description: string;
      dueAt: Date | null;
      status: string;
      assigneeId: string | null;
      completedAt?: Date;
      completedBy?: string;
    }> = [
      // SETUP (13 tasks — 9 DONE, 2 IN_PROGRESS, 1 TODO, 1 OVERDUE)
      { zoneId: 'zone_gate_a', phase: 'SETUP', title: 'Inspect barricades and queue lanes at Main Gate A', description: 'Verify steel barriers and emergency egress clearance.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_zl_gate_a', completedAt: startsAt, completedBy: 'usr_zl_gate_a' },
      { zoneId: 'zone_gate_b', phase: 'SETUP', title: 'Deploy metal detectors and frisking booths at Gate B', description: 'Confirm power backup and 4 active scanning lanes.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_zl_gate_b', completedAt: startsAt, completedBy: 'usr_zl_gate_b' },
      { zoneId: 'zone_stage', phase: 'SETUP', title: 'Complete main stage structural & audio safety sign-off', description: 'Sound check and stage truss certification complete.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_zl_stage', completedAt: startsAt, completedBy: 'usr_zl_stage' },
      { zoneId: 'zone_medical', phase: 'SETUP', title: 'Stock trauma kits, stretchers, and ORS hydration station', description: 'Confirm ambulance ingress corridor is clear.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_med_1', completedAt: startsAt, completedBy: 'usr_med_1' },
      { zoneId: 'zone_food', phase: 'SETUP', title: 'Verify LPG cylinder valves and fire extinguishers in Food Court', description: 'Check ABC dry-chemical extinguishers at every stall.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_vendor_1', completedAt: startsAt, completedBy: 'usr_vendor_1' },
      { zoneId: 'zone_parking', phase: 'SETUP', title: 'Mark VIP and emergency vehicle lane dividers in Parking P1', description: 'Reflective cones and marshals deployed.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_sec_1', completedAt: startsAt, completedBy: 'usr_sec_1' },
      { zoneId: 'zone_vip', phase: 'SETUP', title: 'Arrange seating cards and hospitality desk in VIP Enclosure', description: 'Verify protocol briefing with VIP volunteers.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_vol_3', completedAt: startsAt, completedBy: 'usr_vol_3' },
      { zoneId: null, phase: 'SETUP', title: 'Test walkie-talkie radio channels across all 7 zones', description: 'Confirm Channel 1 Command and Channel 2 Security clarity.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_operator', completedAt: startsAt, completedBy: 'usr_operator' },
      { zoneId: 'zone_stage', phase: 'SETUP', title: 'Position diesel generator backup for Main Stage lighting', description: 'Fuel level at 100% and ATS tested.', dueAt: startsAt, status: 'DONE', assigneeId: 'usr_sec_2', completedAt: startsAt, completedBy: 'usr_sec_2' },
      { zoneId: 'zone_gate_a', phase: 'SETUP', title: 'Mount directional exit signage along Gate A corridor', description: 'Ensure illuminated exit arrows are visible from 30m.', dueAt: futureShort, status: 'IN_PROGRESS', assigneeId: 'usr_vol_1' },
      { zoneId: 'zone_food', phase: 'SETUP', title: 'Connect potable drinking water tankers at Food Court north', description: 'Inspect tap manifolds and drainage mats.', dueAt: futureShort, status: 'IN_PROGRESS', assigneeId: 'usr_vol_2' },
      { zoneId: 'zone_parking', phase: 'SETUP', title: 'Install floodlight mast #3 at Parking P1 east exit', description: 'Waiting on electrician confirmation before dusk.', dueAt: futureMed, status: 'BLOCKED', assigneeId: 'usr_sec_1' },
      { zoneId: 'zone_gate_b', phase: 'SETUP', title: 'Confirm secondary overflow chute fencing at Main Gate B', description: 'Required before evening cultural procession peak.', dueAt: overdue1, status: 'TODO', assigneeId: 'usr_zl_gate_b' }, // OVERDUE #1

      // OPERATIONS (12 tasks — 2 DONE, 4 IN_PROGRESS, 4 TODO, 1 BLOCKED, 1 OVERDUE)
      { zoneId: 'zone_gate_a', phase: 'OPERATIONS', title: 'Log 15-minute crowd headcount at Main Gate A', description: 'Submit count via Field App crowd counter.', dueAt: futureShort, status: 'IN_PROGRESS', assigneeId: 'usr_zl_gate_a' },
      { zoneId: 'zone_gate_b', phase: 'OPERATIONS', title: 'Monitor entry flow rate at Main Gate B turnstiles', description: 'Open lane 5 & 6 immediately if occupancy exceeds 80%.', dueAt: futureShort, status: 'IN_PROGRESS', assigneeId: 'usr_sec_1' },
      { zoneId: 'zone_stage', phase: 'OPERATIONS', title: 'Maintain 3-meter press and security buffer before Main Stage', description: 'Coordinate with stage security marshals.', dueAt: futureShort, status: 'IN_PROGRESS', assigneeId: 'usr_sec_2' },
      { zoneId: 'zone_medical', phase: 'OPERATIONS', title: 'Hourly readiness check of first-aid and hydration stock', description: 'Record any heat exhaustion walk-ins.', dueAt: futureMed, status: 'TODO', assigneeId: 'usr_med_1' },
      { zoneId: 'zone_food', phase: 'OPERATIONS', title: 'Inspect waste bin clearance cycle across Food Court', description: 'Prevent queue bottlenecks around stall exits.', dueAt: overdue2, status: 'IN_PROGRESS', assigneeId: 'usr_zl_food' }, // OVERDUE #2
      { zoneId: 'zone_vip', phase: 'OPERATIONS', title: 'Escort visiting dignitaries from Gate A to VIP Enclosure', description: 'Coordinate arrival timing with Command Operator.', dueAt: futureMed, status: 'TODO', assigneeId: 'usr_vol_3' },
      { zoneId: 'zone_gate_a', phase: 'OPERATIONS', title: 'Staff Lost & Found help desk near Main Gate A', description: 'Log any lost-person report immediately in Field App.', dueAt: futureMed, status: 'DONE', assigneeId: 'usr_vol_1', completedAt: now, completedBy: 'usr_vol_1' },
      { zoneId: 'zone_stage', phase: 'OPERATIONS', title: 'Coordinate Odissi ensemble backstage transition', description: 'Verify stage wings remain clear of spectators.', dueAt: futureMed, status: 'TODO', assigneeId: 'usr_zl_stage' },
      { zoneId: null, phase: 'OPERATIONS', title: 'Mid-event shift handover briefing with all Zone Leads', description: 'Review crowd trends and open incidents.', dueAt: futureLong, status: 'TODO', assigneeId: 'usr_operator' },
      { zoneId: 'zone_parking', phase: 'OPERATIONS', title: 'Guide shuttle buses into Parking P1 south bay', description: 'Keep ambulance exit gate unobstructed.', dueAt: futureMed, status: 'IN_PROGRESS', assigneeId: 'usr_sec_1' },
      { zoneId: 'zone_food', phase: 'OPERATIONS', title: 'Audit vendor hygiene and stall power load balance', description: 'Check circuit breaker temperature on panel B.', dueAt: futureLong, status: 'BLOCKED', assigneeId: 'usr_vendor_1' },
      { zoneId: null, phase: 'OPERATIONS', title: 'Broadcast public announcement for evening main performance', description: 'Send operational notice to all zone teams.', dueAt: futureShort, status: 'DONE', assigneeId: 'usr_director', completedAt: now, completedBy: 'usr_director' },
    ];

    for (const t of tasksData) {
      await prisma.task.create({
        data: {
          eventId: DEMO_EVENT_ID,
          zoneId: t.zoneId,
          phase: t.phase,
          title: t.title,
          description: t.description,
          dueAt: t.dueAt,
          status: t.status,
          assigneeId: t.assigneeId,
          completedAt: t.completedAt ?? null,
          completedBy: t.completedBy ?? null,
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        eventId: DEMO_EVENT_ID,
        actorId: 'usr_director',
        action: 'event.seeded',
        entity: 'Event',
        entityId: DEMO_EVENT_ID,
        before: null,
        after: JSON.stringify({
          name: 'Bhubaneswar Cultural Festival',
          zones: DEMO_ZONES.length,
          users: DEMO_USERS.length - 1,
          tasks: tasksData.length,
        }),
      },
    });

    // Incidents for the Bhubaneswar Cultural Festival
    const bbsrAckDue = new Date(now.getTime() + 6 * 60 * 1000);
    const bbsrResolveDue = new Date(now.getTime() + 30 * 60 * 1000);

    await prisma.incident.create({
      data: {
        id: 'inc_bbsr_gate_b_queue',
        eventId: DEMO_EVENT_ID,
        zoneId: 'zone_gate_b',
        type: 'CROWD_SURGE',
        severity: 'SEV2',
        status: 'OPEN',
        title: 'Entry queue building up at Main Gate B turnstiles',
        description: 'Evening headline-performance rush forming faster than scanning lanes can clear; queue spilling onto the approach road.',
        assignedTeam: 'SECURITY',
        reporterId: 'usr_zl_gate_b',
        assigneeId: 'usr_sec_1',
        ackDueAt: bbsrAckDue,
        resolveDueAt: bbsrResolveDue,
        events: {
          create: [
            {
              actorId: 'usr_zl_gate_b',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Reported queue spilling onto approach road at Gate B.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_bbsr_stage_push',
        eventId: DEMO_EVENT_ID,
        zoneId: 'zone_stage',
        type: 'CROWD_SURGE',
        severity: 'SEV1',
        status: 'ACKNOWLEDGED',
        title: 'Forward push near Main Stage front barricade during Odissi ensemble',
        description: 'Front-of-stage pressure rising as the Odissi ensemble took the stage; reinforce barricade line and hold stage-side intake.',
        assignedTeam: 'SECURITY',
        reporterId: 'usr_sec_2',
        assigneeId: 'usr_zl_stage',
        ackDueAt: new Date(now.getTime() + 4 * 60 * 1000),
        resolveDueAt: new Date(now.getTime() + 20 * 60 * 1000),
        ackedAt: new Date(now.getTime() - 3 * 60 * 1000),
        events: {
          create: [
            {
              actorId: 'usr_sec_2',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Reported forward crowd push near Main Stage barricade row 1.' }),
            },
            {
              actorId: 'usr_zl_stage',
              kind: 'ACKED',
              payload: JSON.stringify({ note: 'Paused stage-side intake and redeployed 4 marshals to barricade row 1.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_bbsr_food_lpg',
        eventId: DEMO_EVENT_ID,
        zoneId: 'zone_food',
        type: 'EQUIPMENT_FAILURE',
        severity: 'SEV2',
        status: 'IN_PROGRESS',
        title: 'LPG cylinder valve leak suspected at Food Court stall 6',
        description: 'Smell of gas reported near stall 6; stall isolated, cylinder moved to safety zone and stall power cut.',
        assignedTeam: 'VENDOR_COORD',
        reporterId: 'usr_zl_food',
        assigneeId: 'usr_vendor_1',
        ackDueAt: new Date(now.getTime() + 5 * 60 * 1000),
        resolveDueAt: new Date(now.getTime() + 25 * 60 * 1000),
        ackedAt: new Date(now.getTime() - 6 * 60 * 1000),
        events: {
          create: [
            {
              actorId: 'usr_zl_food',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Reported suspected LPG valve leak at Food Court stall 6.' }),
            },
            {
              actorId: 'usr_vendor_1',
              kind: 'STATUS_CHANGED',
              payload: JSON.stringify({ status: 'IN_PROGRESS', note: 'Stall isolated, cylinder moved to safety zone; awaiting vendor replacement valve.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_bbsr_lost_child',
        eventId: DEMO_EVENT_ID,
        zoneId: 'zone_gate_a',
        type: 'LOST_PERSON',
        severity: 'SEV3',
        status: 'RESOLVED',
        title: 'Lost child reunited with parents at Main Gate A help desk',
        description: '8-year-old separated from parents near Food Court; found at Gate A help desk within 12 minutes.',
        assignedTeam: 'ZONE_LEAD',
        reporterId: 'usr_vol_1',
        assigneeId: 'usr_zl_gate_a',
        reportedAt: new Date(now.getTime() - 40 * 60 * 1000),
        ackDueAt: new Date(now.getTime() - 30 * 60 * 1000),
        resolveDueAt: new Date(now.getTime() - 15 * 60 * 1000),
        ackedAt: new Date(now.getTime() - 36 * 60 * 1000),
        resolvedAt: new Date(now.getTime() - 28 * 60 * 1000),
        resolutionNote: 'Child reunited with parents after PA announcement; logged in Field App.',
        events: {
          create: [
            {
              actorId: 'usr_vol_1',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Lost child reported near Food Court; description broadcast over PA.' }),
            },
            {
              actorId: 'usr_zl_gate_a',
              kind: 'RESOLVED',
              payload: JSON.stringify({ note: 'Child reunited with parents at Gate A help desk.' }),
            },
          ],
        },
      },
    });

    await prisma.alert.createMany({
      data: [
        { eventId: DEMO_EVENT_ID, zoneId: 'zone_gate_b', incidentId: 'inc_bbsr_gate_b_queue', kind: 'INCIDENT_SEV2', severity: 'CRITICAL', message: 'SEV2 crowd surge risk at Main Gate B — entry queue approaching road spill.', createdAt: new Date(now.getTime() - 18 * 60 * 1000) },
        { eventId: DEMO_EVENT_ID, zoneId: 'zone_stage', incidentId: 'inc_bbsr_stage_push', kind: 'INCIDENT_SEV1', severity: 'CRITICAL', message: 'SEV1 forward push near Main Stage barricade — intake held, marshals reinforcing.', createdAt: new Date(now.getTime() - 12 * 60 * 1000) },
        { eventId: DEMO_EVENT_ID, zoneId: 'zone_food', incidentId: 'inc_bbsr_food_lpg', kind: 'INCIDENT_SEV2', severity: 'CRITICAL', message: 'SEV2 equipment failure at Food Court stall 6 — LPG valve leak suspected, stall isolated.', createdAt: new Date(now.getTime() - 8 * 60 * 1000) },
        { eventId: DEMO_EVENT_ID, zoneId: 'zone_stage', kind: 'INFO', severity: 'INFO', message: 'Evening main performance begins at Main Stage in 15 minutes; all zone leads confirm headcount logs.', createdAt: new Date(now.getTime() - 5 * 60 * 1000) },
        { eventId: DEMO_EVENT_ID, zoneId: 'zone_parking', kind: 'INFO', severity: 'INFO', message: 'Evening shuttle convoy arriving — expect Parking P1 influx over the next 30 minutes.', createdAt: new Date(now.getTime() - 2 * 60 * 1000) },
      ],
    });

    await prisma.broadcast.createMany({
      data: [
        {
          eventId: DEMO_EVENT_ID,
          sentBy: 'usr_director',
          audience: 'ALL',
          message: 'Bhubaneswar Cultural Festival Operations LIVE: evening Odissi ensemble underway. Zone leads submit headcounts every 15 mins.',
        },
        {
          eventId: DEMO_EVENT_ID,
          sentBy: 'usr_operator',
          audience: 'ROLE:SECURITY',
          message: 'Main Stage intake is paused — hold barricade row 1 and clear the press corridor before reopening.',
        },
        {
          eventId: DEMO_EVENT_ID,
          sentBy: 'usr_med_1',
          audience: 'ALL',
          message: 'Medical advisory: keep Food Court aisle 2 clear while the stall 6 LPG check is underway; hydration point remains open.',
        },
      ],
    });

    // Additional audit log entries for a richer audit trail
    await prisma.auditLog.createMany({
      data: [
        { eventId: DEMO_EVENT_ID, actorId: 'usr_zl_gate_a', action: 'zone.created', entity: 'Zone', entityId: 'zone_gate_a', before: null, after: JSON.stringify({ name: 'Main Gate A', capacity: 1500 }) },
        { eventId: DEMO_EVENT_ID, actorId: 'usr_operator', action: 'staff.created', entity: 'StaffAssignment', entityId: 'usr_sec_1', before: null, after: JSON.stringify({ userId: 'usr_sec_1', role: 'SECURITY', zoneId: 'zone_gate_b' }) },
        { eventId: DEMO_EVENT_ID, actorId: 'usr_operator', action: 'task.created', entity: 'Task', entityId: 'log-gate-a-headcount', before: null, after: JSON.stringify({ title: 'Log 15-minute crowd headcount at Main Gate A', phase: 'OPERATIONS', status: 'IN_PROGRESS' }) },
        { eventId: DEMO_EVENT_ID, actorId: 'usr_vol_1', action: 'task.completed', entity: 'Task', entityId: 'lost-found-desk-gate-a', before: JSON.stringify({ status: 'IN_PROGRESS' }), after: JSON.stringify({ status: 'DONE' }) },
        { eventId: DEMO_EVENT_ID, actorId: 'usr_sec_2', action: 'incident.created', entity: 'Incident', entityId: 'inc_bbsr_stage_push', before: null, after: JSON.stringify({ severity: 'SEV1', title: 'Forward push near Main Stage front barricade' }) },
        { eventId: DEMO_EVENT_ID, actorId: 'usr_director', action: 'broadcast.sent', entity: 'Broadcast', entityId: 'bbsr-broadcast-1', before: null, after: JSON.stringify({ audience: 'ALL', message: 'Bhubaneswar Cultural Festival Operations LIVE' }) },
      ],
    });
  }

  // Event 2: SOA ITER College Tech & Cultural Fest + Concert (Bhubaneswar)
  const existingSoaFest = await prisma.event.findUnique({ where: { id: SOA_FEST_EVENT_ID } });
  if (!existingSoaFest) {
    const festStart = new Date(now.getTime() - 60 * 60 * 1000);
    const festEnd = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    const festOverdue = new Date(now.getTime() - 18 * 60 * 1000);
    const festSoon = new Date(now.getTime() + 35 * 60 * 1000);
    const festMid = new Date(now.getTime() + 90 * 60 * 1000);

    await prisma.event.create({
      data: {
        id: SOA_FEST_EVENT_ID,
        name: 'SOA ITER Tech & Cultural Fest',
        type: 'CULTURAL_FESTIVAL',
        venue: 'SOA ITER Campus, Khandagiri, Bhubaneswar, Odisha',
        startsAt: festStart,
        endsAt: festEnd,
        status: 'LIVE',
        expectedAttendance: 8500,
      },
    });

    for (const z of SOA_FEST_ZONES) {
      await prisma.zone.create({
        data: {
          id: z.id,
          eventId: SOA_FEST_EVENT_ID,
          name: z.name,
          type: z.type,
          capacity: z.capacity,
          lat: z.lat,
          lng: z.lng,
          currentBand: z.band,
          lastReadingAt: now,
        },
      });
    }

    const soaStaff: Array<{
      id: string;
      name: string;
      phone: string;
      role: string;
      zoneId: string | null;
    }> = [
      { id: 'usr_soa_director', name: 'Keshab Padhan', phone: '+918984052717', role: 'EVENT_DIRECTOR', zoneId: null },
      { id: 'usr_soa_operator', name: 'Anuska Singh', phone: '+917978786850', role: 'COMMAND_OPERATOR', zoneId: null },
      { id: 'usr_soa_zl_gate', name: 'Debashree Ganguly', phone: '+917070945977', role: 'ZONE_LEAD', zoneId: 'zone_soa_gate' },
      { id: 'usr_soa_zl_concert', name: 'Shreyash Sinha', phone: '+918825288946', role: 'ZONE_LEAD', zoneId: 'zone_soa_concert' },
      { id: 'usr_director', name: 'Dr. Pradeep Mohanty', phone: '+919861000001', role: 'EVENT_DIRECTOR', zoneId: null },
      { id: 'usr_operator', name: 'Kn0t', phone: '+919861000002', role: 'COMMAND_OPERATOR', zoneId: null },
      { id: 'usr_soa_vol_1', name: 'Prabhu Prasad Swain', phone: '+919438104951', role: 'VOLUNTEER', zoneId: 'zone_soa_tech' },
      { id: 'usr_soa_zl_food', name: 'Niharika Senapati', phone: '+919861000025', role: 'ZONE_LEAD', zoneId: 'zone_soa_food' },
      { id: 'usr_soa_sec_1', name: 'Biswajit Parida', phone: '+919861000026', role: 'SECURITY', zoneId: 'zone_soa_gate' },
      { id: 'usr_soa_sec_2', name: 'Tapan Sahu', phone: '+919861000027', role: 'SECURITY', zoneId: 'zone_soa_concert' },
      { id: 'usr_soa_med_1', name: 'Dr. Soumya Ranjan', phone: '+919861000028', role: 'MEDICAL', zoneId: 'zone_soa_medical' },
      { id: 'usr_soa_vendor_1', name: 'Debasis Pradhan', phone: '+919861000029', role: 'VENDOR_COORD', zoneId: 'zone_soa_food' },
      { id: 'usr_vol_keshab', name: 'Shlok Mishra', phone: '+919861000015', role: 'VOLUNTEER', zoneId: 'zone_soa_concert' },
      { id: 'usr_soa_auditor', name: 'Chandan Mishra', phone: '+919861000031', role: 'AUDITOR', zoneId: null },
    ];

    for (const u of soaStaff) {
      await prisma.user.upsert({
        where: { phone: u.phone },
        update: { name: u.name, pinHash, failedLogins: 0, lockedUntil: null },
        create: {
          id: u.id,
          name: u.name,
          phone: u.phone,
          pinHash,
        },
      });

      await prisma.staffAssignment.create({
        data: {
          eventId: SOA_FEST_EVENT_ID,
          userId: u.id,
          role: u.role,
          zoneId: u.zoneId,
          onDuty: true,
        },
      });
    }

    // 8 historical crowd readings over the past 56 minutes per zone for trend charts
    const trendFactors = [0.46, 0.54, 0.62, 0.71, 0.78, 0.86, 0.94, 1.0];
    for (const z of SOA_FEST_ZONES) {
      await prisma.crowdReading.createMany({
        data: trendFactors.map((factor, idx) => ({
          zoneId: z.id,
          count: Math.max(0, Math.round(z.initCount * factor)),
          source: idx % 2 === 0 ? 'SIMULATED' : 'MANUAL',
          suspect: false,
          recordedAt: new Date(now.getTime() - (trendFactors.length - 1 - idx) * 8 * 60 * 1000),
          recordedBy: 'usr_vol_keshab',
        })),
      });
    }

    const festOverdue2 = new Date(now.getTime() - 9 * 60 * 1000);
    const festTeardown = new Date(now.getTime() + 240 * 60 * 1000);

    const soaTasks = [
      // SETUP (7 tasks)
      { zoneId: 'zone_soa_gate', phase: 'SETUP', title: 'Verify student ID & fest pass QR scanners at ITER Main Gate', description: 'Confirm 4 entry lanes active for evening concert rush.', dueAt: festStart, status: 'DONE', assigneeId: 'usr_soa_zl_gate', completedAt: festStart, completedBy: 'usr_soa_zl_gate' },
      { zoneId: 'zone_soa_concert', phase: 'SETUP', title: 'Complete headliner concert line-array soundcheck & truss check', description: 'Verify stage monitor mix and 4m front-of-house barricade.', dueAt: festStart, status: 'DONE', assigneeId: 'usr_soa_zl_concert', completedAt: festStart, completedBy: 'usr_soa_zl_concert' },
      { zoneId: 'zone_soa_auditorium', phase: 'SETUP', title: 'Test Bansuri Guru Auditorium wireless mics & spotlight rig', description: 'Confirm backup battery packs for Battle of Bands.', dueAt: festStart, status: 'DONE', assigneeId: 'usr_soa_zl_concert', completedAt: festStart, completedBy: 'usr_soa_zl_concert' },
      { zoneId: 'zone_soa_tech', phase: 'SETUP', title: 'Power & fire-safety clearance for Robotics & Hackathon booths', description: 'Inspect surge protectors across 32 student project stalls.', dueAt: festStart, status: 'DONE', assigneeId: 'usr_soa_vol_1', completedAt: festStart, completedBy: 'usr_soa_vol_1' },
      { zoneId: 'zone_soa_medical', phase: 'SETUP', title: 'Stage SUM Hospital ambulance & ORS hydration bay', description: 'Keep emergency exit lane clear near academic block.', dueAt: festStart, status: 'DONE', assigneeId: 'usr_soa_med_1', completedAt: festStart, completedBy: 'usr_soa_med_1' },
      { zoneId: 'zone_soa_food', phase: 'SETUP', title: 'Verify LPG safety valves & ABC extinguishers at Food Street', description: 'All 18 campus food stalls inspected before opening.', dueAt: festStart, status: 'DONE', assigneeId: 'usr_soa_vendor_1', completedAt: festStart, completedBy: 'usr_soa_vendor_1' },
      { zoneId: 'zone_soa_concert', phase: 'SETUP', title: 'Position VIP artist green-room escort marshals & barriers', description: 'Verify backstage pass list with security desk.', dueAt: festOverdue, status: 'TODO', assigneeId: 'usr_soa_sec_2' },

      // OPERATIONS (8 tasks)
      { zoneId: 'zone_soa_concert', phase: 'OPERATIONS', title: 'Manage concert pit wristband verification & crowd flow', description: 'Guide student pass holders into east & west arena aisles.', dueAt: festSoon, status: 'IN_PROGRESS', assigneeId: 'usr_vol_keshab' },
      { zoneId: 'zone_soa_concert', phase: 'OPERATIONS', title: 'Log 15-minute Amphitheatre Concert Arena headcounts', description: 'Watch for >85% occupancy surge ahead of DJ & band set.', dueAt: festSoon, status: 'IN_PROGRESS', assigneeId: 'usr_vol_keshab' },
      { zoneId: 'zone_soa_gate', phase: 'OPERATIONS', title: 'Open overflow lane 5 & 6 at ITER Main Gate for alumni', description: 'Prevent queue spillover onto Khandagiri main road.', dueAt: festSoon, status: 'IN_PROGRESS', assigneeId: 'usr_soa_sec_1' },
      { zoneId: 'zone_soa_auditorium', phase: 'OPERATIONS', title: 'Coordinate Battle of Bands & cultural dance backstage queue', description: 'Keep auditorium wing corridors clear between performances.', dueAt: festMid, status: 'TODO', assigneeId: 'usr_soa_zl_concert' },
      { zoneId: 'zone_soa_tech', phase: 'OPERATIONS', title: 'Track Robotics Robo-Wars arena safety shield integrity', description: 'Ensure polycarbonate barrier latches remain locked.', dueAt: festMid, status: 'DONE', assigneeId: 'usr_soa_vol_1', completedAt: now, completedBy: 'usr_soa_vol_1' },
      { zoneId: 'zone_soa_food', phase: 'OPERATIONS', title: 'Monitor food stall queues and waste clearance during rush', description: 'Deploy extra waste bins near south food stalls.', dueAt: festOverdue2, status: 'IN_PROGRESS', assigneeId: 'usr_soa_zl_food' },
      { zoneId: 'zone_soa_food', phase: 'OPERATIONS', title: 'Restock chilled drinking water & ORS dispensers at Food Street', description: 'Waiting on campus tanker refill at north corner.', dueAt: festMid, status: 'BLOCKED', assigneeId: 'usr_soa_vendor_1' },
      { zoneId: 'zone_soa_parking', phase: 'OPERATIONS', title: 'Direct college shuttle buses & guest parking at South Bay', description: 'Keep ambulance ingress unobstructed.', dueAt: festMid, status: 'IN_PROGRESS', assigneeId: 'usr_soa_sec_1' },

      // TEARDOWN (3 tasks)
      { zoneId: 'zone_soa_concert', phase: 'TEARDOWN', title: 'Open all 6 Amphitheatre exit gates for post-concert egress', description: 'Coordinate illuminated exit marshals across South & West ramps.', dueAt: festTeardown, status: 'TODO', assigneeId: 'usr_vol_keshab' },
      { zoneId: 'zone_soa_tech', phase: 'TEARDOWN', title: 'Power down Robotics & Hackathon main distribution boards', description: 'Confirm all student teams collect hardware kits.', dueAt: festTeardown, status: 'TODO', assigneeId: 'usr_soa_vol_1' },
      { zoneId: null, phase: 'TEARDOWN', title: 'Final campus sweep & handover log with SOA Security Office', description: 'Compile incident summary and lost-and-found inventory.', dueAt: festTeardown, status: 'TODO', assigneeId: 'usr_soa_operator' },
    ];

    for (const t of soaTasks) {
      await prisma.task.create({
        data: {
          eventId: SOA_FEST_EVENT_ID,
          zoneId: t.zoneId,
          phase: t.phase,
          title: t.title,
          description: t.description,
          dueAt: t.dueAt,
          status: t.status,
          assigneeId: t.assigneeId,
          completedAt: t.completedAt ?? null,
          completedBy: t.completedBy ?? null,
        },
      });
    }

    const ackDueUrgent = new Date(now.getTime() + 4 * 60 * 1000);
    const resolveDueUrgent = new Date(now.getTime() + 20 * 60 * 1000);
    const ackDueSoon = new Date(now.getTime() + 10 * 60 * 1000);
    const resolveDueMid = new Date(now.getTime() + 40 * 60 * 1000);

    await prisma.incident.create({
      data: {
        id: 'inc_soa_barricade_surge',
        eventId: SOA_FEST_EVENT_ID,
        zoneId: 'zone_soa_concert',
        type: 'CROWD_SURGE',
        severity: 'SEV1',
        status: 'OPEN',
        title: 'Front-pit barricade pressure rising at Amphitheatre Concert Arena',
        description: 'Headliner warm-up set triggered forward crowd push near Left Pit barricade; immediate security reinforcement needed.',
        assignedTeam: 'SECURITY',
        reporterId: 'usr_vol_keshab',
        assigneeId: 'usr_soa_sec_2',
        ackDueAt: ackDueUrgent,
        resolveDueAt: resolveDueUrgent,
        events: {
          create: [
            {
              actorId: 'usr_vol_keshab',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Reported front-pit barricade pressure near Left Speaker Stack.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_soa_concert_queue',
        eventId: SOA_FEST_EVENT_ID,
        zoneId: 'zone_soa_concert',
        type: 'CROWD_SURGE',
        severity: 'SEV2',
        status: 'ACKNOWLEDGED',
        title: 'Heavy student queue buildup at Amphitheatre West Entry',
        description: 'Pre-concert crowd gathering rapidly near West Gate; opening secondary wristband lane.',
        assignedTeam: 'SECURITY',
        reporterId: 'usr_vol_keshab',
        assigneeId: 'usr_soa_sec_2',
        ackDueAt: ackDueSoon,
        resolveDueAt: resolveDueMid,
        ackedAt: new Date(now.getTime() - 5 * 60 * 1000),
        events: {
          create: [
            {
              actorId: 'usr_vol_keshab',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Reported queue congestion at Amphitheatre West Entry prior to concert headliner.' }),
            },
            {
              actorId: 'usr_soa_sec_2',
              kind: 'ACKED',
              payload: JSON.stringify({ note: 'Deployed 2 additional security marshals and opened overflow lane.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_soa_power_tech',
        eventId: SOA_FEST_EVENT_ID,
        zoneId: 'zone_soa_tech',
        type: 'POWER_FAILURE',
        severity: 'SEV2',
        status: 'IN_PROGRESS',
        title: 'Sub-panel breaker trip at Robotics & Tech Expo Bay B',
        description: 'Overload on 3D-printer and autonomous rover charging strip; switching bay to backup feeder.',
        assignedTeam: 'VENDOR_COORD',
        reporterId: 'usr_soa_vol_1',
        assigneeId: 'usr_soa_vendor_1',
        ackDueAt: ackDueSoon,
        resolveDueAt: resolveDueMid,
        ackedAt: new Date(now.getTime() - 14 * 60 * 1000),
        events: {
          create: [
            {
              actorId: 'usr_soa_vol_1',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Power lost across stalls 14-20 in Robotics Pavilion.' }),
            },
            {
              actorId: 'usr_soa_vendor_1',
              kind: 'STATUS_CHANGED',
              payload: JSON.stringify({ status: 'IN_PROGRESS', note: 'Campus electrician isolating faulty strip and resetting MCB.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_soa_medical_hydration',
        eventId: SOA_FEST_EVENT_ID,
        zoneId: 'zone_soa_food',
        type: 'MEDICAL',
        severity: 'SEV3',
        status: 'OPEN',
        title: 'Mild dehydration reported near Campus Food Street',
        description: 'Participant feeling dizzy after robotics demo; escorted toward SUM Medical Bay.',
        assignedTeam: 'MEDICAL',
        reporterId: 'usr_vol_keshab',
        assigneeId: 'usr_soa_med_1',
        ackDueAt: ackDueSoon,
        resolveDueAt: resolveDueMid,
        events: {
          create: [
            {
              actorId: 'usr_vol_keshab',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Requested first-aid hydration support at Campus Food Street.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_soa_lost_pass',
        eventId: SOA_FEST_EVENT_ID,
        zoneId: 'zone_soa_gate',
        type: 'LOST_PERSON',
        severity: 'SEV3',
        status: 'RESOLVED',
        title: 'Lost student ID card & concert wristband recovered at ITER Main Gate',
        description: 'Found near QR scanner lane 2; verified student registration and returned at help desk.',
        assignedTeam: 'ZONE_LEAD',
        reporterId: 'usr_soa_sec_1',
        assigneeId: 'usr_soa_zl_gate',
        reportedAt: new Date(now.getTime() - 45 * 60 * 1000),
        ackDueAt: new Date(now.getTime() - 35 * 60 * 1000),
        resolveDueAt: new Date(now.getTime() - 10 * 60 * 1000),
        ackedAt: new Date(now.getTime() - 41 * 60 * 1000),
        resolvedAt: new Date(now.getTime() - 28 * 60 * 1000),
        resolutionNote: 'Returned to student after verifying SOA registration ID.',
        events: {
          create: [
            {
              actorId: 'usr_soa_sec_1',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Student ID & pass handed to Gate A desk.' }),
            },
            {
              actorId: 'usr_soa_zl_gate',
              kind: 'RESOLVED',
              payload: JSON.stringify({ note: 'Returned to student after verifying SOA registration ID.' }),
            },
          ],
        },
      },
    });

    await prisma.alert.createMany({
      data: [
        {
          eventId: SOA_FEST_EVENT_ID,
          zoneId: 'zone_soa_concert',
          kind: 'CROWD_WARN',
          severity: 'WARN',
          message: 'Amphitheatre Concert Arena reached 82% capacity (3,280 / 4,000) ahead of headliner concert.',
        },
        {
          eventId: SOA_FEST_EVENT_ID,
          zoneId: 'zone_soa_concert',
          incidentId: 'inc_soa_barricade_surge',
          kind: 'INCIDENT_SEV1',
          severity: 'CRITICAL',
          message: 'SEV1 Crowd Surge reported at Amphitheatre Concert Arena — immediate security response required.',
        },
      ],
    });

    // Additional SOA fest alerts for a fuller alert feed
    await prisma.alert.createMany({
      data: [
        { eventId: SOA_FEST_EVENT_ID, zoneId: 'zone_soa_food', kind: 'CROWD_WARN', severity: 'WARN', message: 'Campus Food & Stall Street reached 83% capacity (580 / 700) during the dinner rush.', createdAt: new Date(now.getTime() - 22 * 60 * 1000) },
        { eventId: SOA_FEST_EVENT_ID, zoneId: 'zone_soa_tech', incidentId: 'inc_soa_power_tech', kind: 'INCIDENT_SEV2', severity: 'CRITICAL', message: 'SEV2 power failure at Robotics & Tech Expo Bay B — backup feeder switching in progress.', createdAt: new Date(now.getTime() - 12 * 60 * 1000) },
        { eventId: SOA_FEST_EVENT_ID, zoneId: 'zone_soa_auditorium', kind: 'INFO', severity: 'INFO', message: 'Battle of Bands round 2 begins at Bansuri Guru Auditorium; backstage queue marshals in position.', createdAt: new Date(now.getTime() - 8 * 60 * 1000) },
      ],
    });

    await prisma.broadcast.createMany({
      data: [
        {
          eventId: SOA_FEST_EVENT_ID,
          sentBy: 'usr_soa_director',
          audience: 'ALL',
          message: 'SOA ITER Fest Operations LIVE: Headliner concert gates open at 18:30 IST. All volunteers report zone headcounts every 15 mins.',
        },
        {
          eventId: SOA_FEST_EVENT_ID,
          sentBy: 'usr_soa_operator',
          audience: 'ROLE:VOLUNTEER',
          message: 'Keshab & Concert Arena volunteers: keep West Entry overflow lane open and direct VIP pass holders to South Ramp.',
        },
        {
          eventId: SOA_FEST_EVENT_ID,
          sentBy: 'usr_soa_operator',
          audience: 'ZONE:zone_soa_concert',
          message: 'Concert Arena Security & Volunteers: hold West Entry intake for 3 minutes while front-pit pressure clears.',
        },
        {
          eventId: SOA_FEST_EVENT_ID,
          sentBy: 'usr_soa_med_1',
          audience: 'ALL',
          message: 'SUM Medical Bay advisory: direct any dehydrated attendees to the shaded ORS hydration point beside Academic Block C.',
        },
      ],
    });

    await prisma.auditLog.create({
      data: {
        eventId: SOA_FEST_EVENT_ID,
        actorId: 'usr_soa_director',
        action: 'event.seeded',
        entity: 'Event',
        entityId: SOA_FEST_EVENT_ID,
        before: null,
        after: JSON.stringify({
          name: 'SOA ITER Tech & Cultural Fest',
          zones: SOA_FEST_ZONES.length,
          staff: soaStaff.length,
          tasks: soaTasks.length,
        }),
      },
    });
  }

  // Event 3: Puri Rath Yatra — Grand Road / Badadanda procession
  const existingPuriRathYatra = await prisma.event.findUnique({ where: { id: PURI_RATH_YATRA_EVENT_ID } });
  if (!existingPuriRathYatra) {
    const rathStart = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const rathEnd = new Date(now.getTime() + 8 * 60 * 60 * 1000);
    const rathOverdue = new Date(now.getTime() - 20 * 60 * 1000);
    const rathSoon = new Date(now.getTime() + 40 * 60 * 1000);
    const rathMid = new Date(now.getTime() + 100 * 60 * 1000);

    await prisma.event.create({
      data: {
        id: PURI_RATH_YATRA_EVENT_ID,
        name: 'Puri Rath Yatra',
        type: 'CULTURAL_FESTIVAL',
        venue: 'Grand Road (Badadanda) & Jagannath Temple, Puri, Odisha',
        startsAt: rathStart,
        endsAt: rathEnd,
        status: 'LIVE',
        expectedAttendance: 25000,
      },
    });

    for (const z of PURI_RATH_YATRA_ZONES) {
      await prisma.zone.create({
        data: {
          id: z.id,
          eventId: PURI_RATH_YATRA_EVENT_ID,
          name: z.name,
          type: z.type,
          capacity: z.capacity,
          lat: z.lat,
          lng: z.lng,
          currentBand: z.band,
          lastReadingAt: now,
        },
      });
    }

    for (const u of PURI_RATH_YATRA_USERS) {
      await prisma.user.upsert({
        where: { phone: u.phone },
        update: { name: u.name, pinHash, failedLogins: 0, lockedUntil: null },
        create: {
          id: u.id,
          name: u.name,
          phone: u.phone,
          pinHash,
        },
      });

      await prisma.staffAssignment.create({
        data: {
          eventId: PURI_RATH_YATRA_EVENT_ID,
          userId: u.id,
          role: u.role,
          zoneId: u.zoneId,
          onDuty: true,
        },
      });
    }

    // Historical crowd readings per zone for trend charts (12 points over ~55 min)
    const trendFactors = [0.38, 0.45, 0.52, 0.59, 0.66, 0.74, 0.82, 0.90, 0.95, 0.99, 1.03, 1.0];
    for (const z of PURI_RATH_YATRA_ZONES) {
      await prisma.crowdReading.createMany({
        data: trendFactors.map((factor, idx) => ({
          zoneId: z.id,
          count: Math.max(0, Math.round(z.initCount * factor)),
          source: idx % 3 === 0 ? 'SENSOR' : idx % 2 === 0 ? 'SIMULATED' : 'MANUAL',
          suspect: factor > 0.95,
          recordedAt: new Date(now.getTime() - (trendFactors.length - 1 - idx) * 5 * 60 * 1000),
          recordedBy: 'usr_puri_operator',
        })),
      });
    }

    const rathTasks = [
      // SETUP
      { zoneId: 'zone_puri_temple_gate', phase: 'SETUP', title: 'Barricade temple main gate entry lanes', description: 'Deploy steel barricades and queue marshals ahead of morning mangala aarti rush.', dueAt: rathStart, status: 'DONE', assigneeId: 'usr_puri_zl_gate', completedAt: rathStart, completedBy: 'usr_puri_zl_gate' },
      { zoneId: 'zone_puri_chariot_assembly', phase: 'SETUP', title: 'Inspect Nandighosa chariot wheels & ropes', description: 'Verify wooden wheel integrity and rope lashing before chariot pulling begins.', dueAt: rathStart, status: 'DONE', assigneeId: 'usr_puri_zl_road', completedAt: rathStart, completedBy: 'usr_puri_zl_road' },
      { zoneId: 'zone_puri_medical', phase: 'SETUP', title: 'Stock first-aid kits & ORS at medical tent', description: 'Position ambulance standby near Badadanda south end.', dueAt: rathStart, status: 'DONE', assigneeId: 'usr_puri_med_1', completedAt: rathStart, completedBy: 'usr_puri_med_1' },
      { zoneId: 'zone_puri_water', phase: 'SETUP', title: 'Fill drinking water tanks at Grand Road stations', description: 'Check water quality and tap flow at all six roadside points.', dueAt: rathSoon, status: 'IN_PROGRESS', assigneeId: 'usr_puri_vol_1' },
      { zoneId: 'zone_puri_badadanda_north', phase: 'SETUP', title: 'Mark procession lane dividers on Badadanda North', description: 'Paint lane separators for chariot rope teams and spectator corridor.', dueAt: rathSoon, status: 'TODO', assigneeId: 'usr_puri_sec_1' },

      // OPERATIONS
      { zoneId: 'zone_puri_badadanda_south', phase: 'OPERATIONS', title: 'Monitor Badadanda South crowd density', description: 'Keep occupancy below 80%; deploy extra marshals if surge begins.', dueAt: rathSoon, status: 'IN_PROGRESS', assigneeId: 'usr_puri_zl_road' },
      { zoneId: 'zone_puri_temple_gate', phase: 'OPERATIONS', title: 'Log temple gate entry headcounts every 15 min', description: 'Submit counts via Field App for Command Center dashboard.', dueAt: rathSoon, status: 'IN_PROGRESS', assigneeId: 'usr_puri_zl_gate' },
      { zoneId: 'zone_puri_chariot_assembly', phase: 'OPERATIONS', title: 'Coordinate chariot rope handoff between pulls', description: 'Manage volunteer rotation and rest breaks at assembly point.', dueAt: rathMid, status: 'TODO', assigneeId: 'usr_puri_vol_1' },
      { zoneId: 'zone_puri_medical', phase: 'OPERATIONS', title: 'Treat heat-exhaustion walk-ins at medical tent', description: 'Log all cases and arrange ambulance transfer if needed.', dueAt: rathMid, status: 'TODO', assigneeId: 'usr_puri_med_1' },
      { zoneId: 'zone_puri_water', phase: 'OPERATIONS', title: 'Refill water dispensers during peak procession hours', description: 'Coordinate tanker refill at Grand Road east end.', dueAt: rathOverdue, status: 'OVERDUE', assigneeId: 'usr_puri_vol_1' },
      { zoneId: 'zone_puri_parking', phase: 'OPERATIONS', title: 'Direct pilgrim vehicles into Parking P1 bays', description: 'Keep fire-lane clear and guide overflow to south lot.', dueAt: rathSoon, status: 'IN_PROGRESS', assigneeId: 'usr_puri_zl_parking' },
      { zoneId: 'zone_puri_vip', phase: 'OPERATIONS', title: 'Escort dignitaries to VIP enclosure viewing stand', description: 'Verify VIP pass list and coordinate with temple protocol office.', dueAt: rathMid, status: 'TODO', assigneeId: 'usr_puri_sec_3' },
      { zoneId: 'zone_puri_lost_found', phase: 'OPERATIONS', title: 'Log lost-child and found-items reports at help desk', description: 'Reunite separated pilgrims and tag found belongings.', dueAt: rathMid, status: 'TODO', assigneeId: 'usr_puri_vol_2' },
      { zoneId: 'zone_puri_fire', phase: 'OPERATIONS', title: 'Inspect fire extinguishers & hydrants along Grand Road', description: 'Confirm pressure gauges charged and access routes clear.', dueAt: rathSoon, status: 'TODO', assigneeId: 'usr_puri_sec_2' },

      // TEARDOWN
      { zoneId: 'zone_puri_chariot_assembly', phase: 'TEARDOWN', title: 'Secure chariots & store ropes after final pull', description: 'Park chariots at temple compound and inventory all gear.', dueAt: rathEnd, status: 'TODO', assigneeId: 'usr_puri_zl_road' },
      { zoneId: 'zone_puri_badadanda_north', phase: 'TEARDOWN', title: 'Clear lane dividers & barricades from Badadanda North', description: 'Remove painted markers and fold steel barricades.', dueAt: rathEnd, status: 'TODO', assigneeId: 'usr_puri_sec_1' },
      { zoneId: 'zone_puri_medical', phase: 'TEARDOWN', title: 'Pack up medical tent & reconcile first-aid stock', description: 'Hand over unused kits to Puri district hospital.', dueAt: rathEnd, status: 'TODO', assigneeId: 'usr_puri_med_1' },
      { zoneId: null, phase: 'TEARDOWN', title: 'Final shift-handover briefing with all Puri zone leads', description: 'Compile incident summary, lost-and-found, and headcount report.', dueAt: rathEnd, status: 'TODO', assigneeId: 'usr_puri_operator' },
    ];

    for (const t of rathTasks) {
      await prisma.task.create({
        data: {
          eventId: PURI_RATH_YATRA_EVENT_ID,
          zoneId: t.zoneId,
          phase: t.phase,
          title: t.title,
          description: t.description,
          dueAt: t.dueAt,
          status: t.status,
          assigneeId: t.assigneeId,
          completedAt: t.completedAt ?? null,
          completedBy: t.completedBy ?? null,
        },
      });
    }

    // Extra tasks for the larger Puri Rath Yatra scope
    const rathExtraTasks = [
      // SETUP
      { zoneId: 'zone_puri_lost_found', phase: 'SETUP', title: 'Set up Lost & Found desk near Badadanda North', description: 'Register desk with PA system and tagging supplies for found belongings.', dueAt: rathStart, status: 'DONE', assigneeId: 'usr_puri_vol_2', completedAt: rathStart, completedBy: 'usr_puri_vol_2' },
      { zoneId: 'zone_puri_vip', phase: 'SETUP', title: 'Prepare VIP viewing stand & dignitary seating', description: 'Arrange shaded enclosure, water, and protocol signage for visiting dignitaries.', dueAt: rathStart, status: 'DONE', assigneeId: 'usr_puri_sec_3', completedAt: rathStart, completedBy: 'usr_puri_sec_3' },
      { zoneId: 'zone_puri_parking', phase: 'SETUP', title: 'Mark parking bays & fire lanes at Pilgrim Parking P1', description: 'Paint bay dividers and keep ambulance/fire lanes clear.', dueAt: rathSoon, status: 'DONE', assigneeId: 'usr_puri_zl_parking', completedAt: rathSoon, completedBy: 'usr_puri_zl_parking' },
      { zoneId: 'zone_puri_fire', phase: 'SETUP', title: 'Position fire extinguishers & hydrant access points', description: 'Place extinguishers every 50m along Grand Road and verify hydrant valves.', dueAt: rathSoon, status: 'TODO', assigneeId: 'usr_puri_sec_2' },

      // OPERATIONS
      { zoneId: 'zone_puri_temple_gate', phase: 'OPERATIONS', title: 'Manage darshan queue flow at temple gate', description: 'Regulate entry batches to prevent gate crush during peak hours.', dueAt: rathSoon, status: 'IN_PROGRESS', assigneeId: 'usr_puri_zl_gate' },
      { zoneId: 'zone_puri_chariot_assembly', phase: 'OPERATIONS', title: 'Monitor chariot alignment on Grand Road', description: 'Ensure all three chariots stay centered on the rope lane during pull.', dueAt: rathMid, status: 'TODO', assigneeId: 'usr_puri_zl_road' },
      { zoneId: 'zone_puri_lost_found', phase: 'OPERATIONS', title: 'Process found-items log at Lost & Found desk', description: 'Tag and store found phones, wallets, and footwear; match with loss reports.', dueAt: rathMid, status: 'IN_PROGRESS', assigneeId: 'usr_puri_vol_2' },
      { zoneId: 'zone_puri_vip', phase: 'OPERATIONS', title: 'Escort VIP guests to temple inner sanctum', description: 'Coordinate with temple priests for priority darshan access.', dueAt: rathMid, status: 'TODO', assigneeId: 'usr_puri_sec_3' },
      { zoneId: 'zone_puri_parking', phase: 'OPERATIONS', title: 'Direct overflow vehicles to south lot', description: 'P1 at capacity; guide excess pilgrim vehicles to Badadanda South overflow.', dueAt: rathSoon, status: 'OVERDUE', assigneeId: 'usr_puri_sec_2' },
      { zoneId: 'zone_puri_fire', phase: 'OPERATIONS', title: 'Conduct fire watch rounds along Grand Road', description: 'Hourly patrol checking for open flames near food stalls and tents.', dueAt: rathMid, status: 'TODO', assigneeId: 'usr_puri_sec_2' },

      // TEARDOWN
      { zoneId: 'zone_puri_lost_found', phase: 'TEARDOWN', title: 'Reconcile unclaimed items & hand over to police', description: 'Log unclaimed belongings and transfer to Puri police lost-property.', dueAt: rathEnd, status: 'TODO', assigneeId: 'usr_puri_vol_2' },
      { zoneId: 'zone_puri_vip', phase: 'TEARDOWN', title: 'Dismantle VIP viewing stand & return protocol items', description: 'Pack chairs, signage, and water; return temple protocol materials.', dueAt: rathEnd, status: 'TODO', assigneeId: 'usr_puri_sec_3' },
      { zoneId: 'zone_puri_parking', phase: 'TEARDOWN', title: 'Clear parking bays & remove bay markers', description: 'Sweep P1 and overflow lot; collect cones and signage.', dueAt: rathEnd, status: 'TODO', assigneeId: 'usr_puri_zl_parking' },
      { zoneId: null, phase: 'TEARDOWN', title: 'Final Puri after-action review with Command Center', description: 'Debrief all zone leads on incidents, crowd peaks, and lessons learned.', dueAt: rathEnd, status: 'TODO', assigneeId: 'usr_puri_operator' },
    ];

    for (const t of rathExtraTasks) {
      await prisma.task.create({
        data: {
          eventId: PURI_RATH_YATRA_EVENT_ID,
          zoneId: t.zoneId,
          phase: t.phase,
          title: t.title,
          description: t.description,
          dueAt: t.dueAt,
          status: t.status,
          assigneeId: t.assigneeId,
          completedAt: t.completedAt ?? null,
          completedBy: t.completedBy ?? null,
        },
      });
    }

    const rathAckDue = new Date(now.getTime() + 5 * 60 * 1000);
    const rathResolveDue = new Date(now.getTime() + 25 * 60 * 1000);

    await prisma.incident.create({
      data: {
        id: 'inc_puri_chariot_wheel',
        eventId: PURI_RATH_YATRA_EVENT_ID,
        zoneId: 'zone_puri_chariot_assembly',
        type: 'EQUIPMENT_FAILURE',
        severity: 'SEV2',
        status: 'OPEN',
        title: 'Nandighosa chariot rear-right wheel wobble at assembly point',
        description: 'Wooden wheel shows lateral play before pulling; pause rope handoff and inspect axle and lashing.',
        assignedTeam: 'SECURITY',
        reporterId: 'usr_puri_vol_1',
        assigneeId: 'usr_puri_sec_1',
        ackDueAt: rathAckDue,
        resolveDueAt: rathResolveDue,
        events: {
          create: [
            {
              actorId: 'usr_puri_vol_1',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Reported wheel wobble on Nandighosa chariot rear-right side.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_puri_lost_child',
        eventId: PURI_RATH_YATRA_EVENT_ID,
        zoneId: 'zone_puri_badadanda_north',
        type: 'LOST_PERSON',
        severity: 'SEV2',
        status: 'ACKNOWLEDGED',
        title: 'Lost child reported near Badadanda North procession corridor',
        description: '7-year-old separated from parents during chariot pull; last seen near rope-handling volunteers.',
        assignedTeam: 'ZONE_LEAD',
        reporterId: 'usr_puri_vol_2',
        assigneeId: 'usr_puri_zl_road',
        ackDueAt: new Date(now.getTime() + 3 * 60 * 1000),
        resolveDueAt: new Date(now.getTime() + 15 * 60 * 1000),
        ackedAt: new Date(now.getTime() - 2 * 60 * 1000),
        events: {
          create: [
            {
              actorId: 'usr_puri_vol_2',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Reported missing child at Badadanda North help point.' }),
            },
            {
              actorId: 'usr_puri_zl_road',
              kind: 'ACKED',
              payload: JSON.stringify({ note: 'Deployed 2 volunteers to search corridor and announced over PA.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_puri_heat_exhaustion',
        eventId: PURI_RATH_YATRA_EVENT_ID,
        zoneId: 'zone_puri_medical',
        type: 'MEDICAL',
        severity: 'SEV3',
        status: 'IN_PROGRESS',
        title: 'Heat exhaustion case at First Aid & Medical Tent',
        description: 'Elderly pilgrim feeling dizzy and dehydrated; moved to shade and given ORS.',
        assignedTeam: 'MEDICAL',
        reporterId: 'usr_puri_med_1',
        assigneeId: 'usr_puri_med_1',
        ackDueAt: new Date(now.getTime() + 8 * 60 * 1000),
        resolveDueAt: new Date(now.getTime() + 30 * 60 * 1000),
        ackedAt: new Date(now.getTime() - 10 * 60 * 1000),
        events: {
          create: [
            {
              actorId: 'usr_puri_med_1',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Heat exhaustion walk-in admitted at medical tent.' }),
            },
            {
              actorId: 'usr_puri_med_1',
              kind: 'STATUS_CHANGED',
              payload: JSON.stringify({ status: 'IN_PROGRESS', note: 'Administering ORS and monitoring vitals.' }),
            },
          ],
        },
      },
    });

    // SEV-1: Barricade breach at temple gate
    const rathSev1Due = new Date(now.getTime() - 45 * 60 * 1000);
    const rathSev1Resolve = new Date(now.getTime() - 15 * 60 * 1000);
    await prisma.incident.create({
      data: {
        id: 'inc_puri_barricade_breach',
        eventId: PURI_RATH_YATRA_EVENT_ID,
        zoneId: 'zone_puri_temple_gate',
        type: 'CROWD_SURGE',
        severity: 'SEV1',
        status: 'RESOLVED',
        escalated: true,
        escalationLevel: 1,
        title: 'Barricade breach at Jagannath Temple Main Gate',
        description: 'Spectator crowd pushed past barricade lane 2 during early darshan rush; gate temporarily closed.',
        assignedTeam: 'SECURITY',
        reporterId: 'usr_puri_zl_gate',
        assigneeId: 'usr_puri_sec_1',
        reportedAt: new Date(now.getTime() - 60 * 60 * 1000),
        ackDueAt: rathSev1Due,
        resolveDueAt: rathSev1Resolve,
        ackedAt: new Date(now.getTime() - 55 * 60 * 1000),
        resolvedAt: new Date(now.getTime() - 15 * 60 * 1000),
        resolutionNote: 'Barricade reinforced, lane reopened, crowd redistributed to Badadanda North.',
        events: {
          create: [
            {
              actorId: 'usr_puri_zl_gate',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Barricade breach reported at temple gate lane 2.' }),
            },
            {
              actorId: 'usr_puri_sec_1',
              kind: 'ACKED',
              payload: JSON.stringify({ note: 'Security deployed 6 marshals to contain breach.' }),
            },
            {
              actorId: 'usr_puri_sec_1',
              kind: 'ESCALATED',
              payload: JSON.stringify({ note: 'Escalated to Command Operator due to SEV1 crowd surge.' }),
            },
            {
              actorId: 'usr_puri_sec_1',
              kind: 'RESOLVED',
              payload: JSON.stringify({ resolutionNote: 'Barricade reinforced and lane reopened after 45 minutes.' }),
            },
          ],
        },
      },
    });

    // SEV-2: Medical tent overflow
    const rathSev2Ack = new Date(now.getTime() - 30 * 60 * 1000);
    const rathSev2Resolve = new Date(now.getTime() - 5 * 60 * 1000);
    await prisma.incident.create({
      data: {
        id: 'inc_puri_medical_overflow',
        eventId: PURI_RATH_YATRA_EVENT_ID,
        zoneId: 'zone_puri_medical',
        type: 'MEDICAL',
        severity: 'SEV2',
        status: 'RESOLVED',
        assignedTeam: 'MEDICAL',
        reporterId: 'usr_puri_med_1',
        assigneeId: 'usr_puri_med_1',
        reportedAt: new Date(now.getTime() - 35 * 60 * 1000),
        ackDueAt: rathSev2Ack,
        resolveDueAt: rathSev2Resolve,
        ackedAt: new Date(now.getTime() - 30 * 60 * 1000),
        resolvedAt: new Date(now.getTime() - 5 * 60 * 1000),
        title: 'First Aid Tent patient overflow during midday heat',
        description: '12 heat-exhaustion walk-ins in 20 minutes; temporary overflow mattresses deployed.',
        resolutionNote: 'Additional ORS stock and 2 volunteer medics brought in; patients stabilized.',
        events: {
          create: [
            {
              actorId: 'usr_puri_med_1',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Medical tent reporting patient overflow from heat exhaustion cases.' }),
            },
            {
              actorId: 'usr_puri_med_1',
              kind: 'ACKED',
              payload: JSON.stringify({ note: 'Acknowledged; requesting additional medical volunteers.' }),
            },
            {
              actorId: 'usr_puri_vol_2',
              kind: 'STATUS_CHANGED',
              payload: JSON.stringify({ status: 'RESOLVED', note: 'Overflow managed with extra staff and supplies.' }),
            },
          ],
        },
      },
    });

    // SEV-3: Lost valuables at VIP enclosure
    const rathSev3Ack = new Date(now.getTime() - 20 * 60 * 1000);
    const rathSev3Resolve = new Date(now.getTime() - 2 * 60 * 1000);
    await prisma.incident.create({
      data: {
        id: 'inc_puri_lost_valuables',
        eventId: PURI_RATH_YATRA_EVENT_ID,
        zoneId: 'zone_puri_vip',
        type: 'LOST_PERSON',
        severity: 'SEV3',
        status: 'RESOLVED',
        assignedTeam: 'SECURITY',
        reporterId: 'usr_puri_sec_3',
        assigneeId: 'usr_puri_sec_3',
        reportedAt: new Date(now.getTime() - 25 * 60 * 1000),
        ackDueAt: rathSev3Ack,
        resolveDueAt: rathSev3Resolve,
        ackedAt: new Date(now.getTime() - 20 * 60 * 1000),
        resolvedAt: new Date(now.getTime() - 2 * 60 * 1000),
        title: 'Lost wallet & phone recovered at VIP enclosure',
        description: 'Dignitary guest reported missing wallet and phone near viewing stand; returned after CCTV review.',
        resolutionNote: 'Items found under VIP seating and returned to owner.',
        events: {
          create: [
            {
              actorId: 'usr_puri_sec_3',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Lost wallet & phone reported at VIP enclosure.' }),
            },
            {
              actorId: 'usr_puri_sec_3',
              kind: 'ACKED',
              payload: JSON.stringify({ note: 'Reviewed CCTV and located items under seating.' }),
            },
            {
              actorId: 'usr_puri_sec_3',
              kind: 'RESOLVED',
              payload: JSON.stringify({ resolutionNote: 'Returned to owner after verification.' }),
            },
          ],
        },
      },
    });

    // SEV-2: Power failure at water station
    await prisma.incident.create({
      data: {
        id: 'inc_puri_food_power',
        eventId: PURI_RATH_YATRA_EVENT_ID,
        zoneId: 'zone_puri_water',
        type: 'POWER_FAILURE',
        severity: 'SEV2',
        status: 'IN_PROGRESS',
        assignedTeam: 'VENDOR_COORD',
        reporterId: 'usr_puri_vendor_1',
        assigneeId: 'usr_puri_vendor_1',
        reportedAt: new Date(now.getTime() - 12 * 60 * 1000),
        ackDueAt: new Date(now.getTime() + 3 * 60 * 1000),
        resolveDueAt: new Date(now.getTime() + 18 * 60 * 1000),
        ackedAt: new Date(now.getTime() - 8 * 60 * 1000),
        title: 'Power failure at drinking water station pumps',
        description: 'Submersible pump at Water Station lost power; water supply interrupted at 2 roadside points.',
        events: {
          create: [
            {
              actorId: 'usr_puri_vendor_1',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Power failure reported at drinking water station pumps.' }),
            },
            {
              actorId: 'usr_puri_vendor_1',
              kind: 'ACKED',
              payload: JSON.stringify({ note: 'Electrician dispatched to restore pump power.' }),
            },
          ],
        },
      },
    });

    await prisma.alert.createMany({
      data: [
        { eventId: PURI_RATH_YATRA_EVENT_ID, zoneId: 'zone_puri_badadanda_south', kind: 'CROWD_WARN', severity: 'WARN', message: 'Badadanda South reached 70% capacity (10,500 / 15,000) ahead of chariot pull.', createdAt: new Date(now.getTime() - 90 * 60 * 1000) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, zoneId: 'zone_puri_chariot_assembly', incidentId: 'inc_puri_chariot_wheel', kind: 'INCIDENT_SEV2', severity: 'CRITICAL', message: 'SEV2 equipment failure reported at Chariot Assembly Point — inspect before pull resumes.', createdAt: new Date(now.getTime() - 85 * 60 * 1000) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, zoneId: 'zone_puri_parking', kind: 'CROWD_WARN', severity: 'WARN', message: 'Pilgrim Parking P1 at 70% capacity (1,400 / 2,000); directing overflow to south lot.', createdAt: new Date(now.getTime() - 80 * 60 * 1000) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, zoneId: 'zone_puri_temple_gate', incidentId: 'inc_puri_barricade_breach', kind: 'INCIDENT_SEV1', severity: 'CRITICAL', message: 'SEV1 barricade breach at Temple Main Gate — crowd surge contained, gate reopened.', createdAt: new Date(now.getTime() - 58 * 60 * 1000) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, zoneId: 'zone_puri_badadanda_north', incidentId: 'inc_puri_lost_child', kind: 'INCIDENT_SEV2', severity: 'CRITICAL', message: 'SEV2 lost person reported at Badadanda North — zone lead searching corridor.', createdAt: new Date(now.getTime() - 25 * 60 * 1000) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, zoneId: 'zone_puri_medical', kind: 'MEDICAL', severity: 'WARN', message: 'First Aid Tent at 85% patient load — heat exhaustion cases rising.', createdAt: new Date(now.getTime() - 32 * 60 * 1000) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, zoneId: 'zone_puri_vip', kind: 'INFO', severity: 'INFO', message: 'VIP dignitary procession entered Badadanda North corridor.', createdAt: new Date(now.getTime() - 20 * 60 * 1000) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, zoneId: 'zone_puri_water', incidentId: 'inc_puri_food_power', kind: 'INCIDENT_SEV2', severity: 'CRITICAL', message: 'SEV2 power failure at drinking water station — supply interrupted at two points.', createdAt: new Date(now.getTime() - 10 * 60 * 1000) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, zoneId: 'zone_puri_badadanda_north', kind: 'CROWD_WARN', severity: 'WARN', message: 'Badadanda North reached 82% capacity (12,300 / 15,000) during chariot pull.', createdAt: new Date(now.getTime() - 5 * 60 * 1000) },
      ],
    });

    await prisma.broadcast.createMany({
      data: [
        {
          eventId: PURI_RATH_YATRA_EVENT_ID,
          sentBy: 'usr_puri_director',
          audience: 'ALL',
          message: 'Puri Rath Yatra Operations LIVE: Chariot pull underway on Grand Road. All volunteers report zone headcounts every 15 mins.',
        },
        {
          eventId: PURI_RATH_YATRA_EVENT_ID,
          sentBy: 'usr_puri_operator',
          audience: 'ROLE:SECURITY',
          message: 'Security marshals: keep Badadanda spectator corridor clear and watch for lane breaches near temple gate.',
        },
        {
          eventId: PURI_RATH_YATRA_EVENT_ID,
          sentBy: 'usr_puri_operator',
          audience: 'ROLE:MEDICAL',
          message: 'Medical teams: heat-exhaustion walk-in admitted at First Aid tent; monitor for more cases in the sun.',
        },
        {
          eventId: PURI_RATH_YATRA_EVENT_ID,
          sentBy: 'usr_puri_zl_parking',
          audience: 'ALL',
          message: 'Parking P1 nearly full — overflow vehicles diverted to south lot near Badadanda South.',
        },
      ],
    });

    await prisma.auditLog.create({
      data: {
        eventId: PURI_RATH_YATRA_EVENT_ID,
        actorId: 'usr_puri_director',
        action: 'event.seeded',
        entity: 'Event',
        entityId: PURI_RATH_YATRA_EVENT_ID,
        before: null,
        after: JSON.stringify({
          name: 'Puri Rath Yatra',
          zones: PURI_RATH_YATRA_ZONES.length,
          staff: PURI_RATH_YATRA_USERS.length,
          tasks: rathTasks.length + rathExtraTasks.length,
        }),
      },
    });

    // Additional audit log entries across entities for a richer audit trail
    await prisma.auditLog.createMany({
      data: [
        { eventId: PURI_RATH_YATRA_EVENT_ID, actorId: 'usr_puri_zl_gate', action: 'zone.created', entity: 'Zone', entityId: 'zone_puri_temple_gate', before: null, after: JSON.stringify({ name: 'Jagannath Temple Main Gate', capacity: 5000 }) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, actorId: 'usr_puri_zl_road', action: 'zone.created', entity: 'Zone', entityId: 'zone_puri_badadanda_north', before: null, after: JSON.stringify({ name: 'Badadanda North (Grand Road)', capacity: 15000 }) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, actorId: 'usr_puri_zl_parking', action: 'zone.created', entity: 'Zone', entityId: 'zone_puri_parking', before: null, after: JSON.stringify({ name: 'Pilgrim Parking P1', capacity: 2000 }) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, actorId: 'usr_puri_operator', action: 'staff.created', entity: 'StaffAssignment', entityId: 'usr_puri_sec_1', before: null, after: JSON.stringify({ userId: 'usr_puri_sec_1', role: 'SECURITY', zoneId: 'zone_puri_badadanda_south' }) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, actorId: 'usr_puri_operator', action: 'staff.created', entity: 'StaffAssignment', entityId: 'usr_puri_vol_2', before: null, after: JSON.stringify({ userId: 'usr_puri_vol_2', role: 'VOLUNTEER', zoneId: 'zone_puri_lost_found' }) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, actorId: 'usr_puri_zl_gate', action: 'task.created', entity: 'Task', entityId: 'barricade-temple-gate', before: null, after: JSON.stringify({ title: 'Barricade temple main gate entry lanes', phase: 'SETUP', status: 'DONE' }) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, actorId: 'usr_puri_med_1', action: 'task.completed', entity: 'Task', entityId: 'stock-first-aid', before: JSON.stringify({ status: 'IN_PROGRESS' }), after: JSON.stringify({ status: 'DONE' }) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, actorId: 'usr_puri_sec_1', action: 'incident.created', entity: 'Incident', entityId: 'inc_puri_barricade_breach', before: null, after: JSON.stringify({ severity: 'SEV1', title: 'Barricade breach at Jagannath Temple Main Gate' }) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, actorId: 'usr_puri_sec_1', action: 'incident.escalated', entity: 'Incident', entityId: 'inc_puri_barricade_breach', before: JSON.stringify({ escalationLevel: 0 }), after: JSON.stringify({ escalationLevel: 1 }) },
        { eventId: PURI_RATH_YATRA_EVENT_ID, actorId: 'usr_puri_director', action: 'broadcast.sent', entity: 'Broadcast', entityId: 'pur-broadcast-1', before: null, after: JSON.stringify({ audience: 'ALL', message: 'Puri Rath Yatra Operations LIVE' }) },
      ],
    });
  }

  // Event 4: Bargarh Dhanu Yatra — world's largest open-air theatre (Mathura Vijay / Kansa Vadh)
  const existingDhanuYatra = await prisma.event.findUnique({ where: { id: DHANU_YATRA_EVENT_ID } });
  if (!existingDhanuYatra) {
    const dhanuStart = new Date(now.getTime() - 3 * 60 * 60 * 1000);
    const dhanuEnd = new Date(now.getTime() + 9 * 60 * 60 * 1000);
    const dhanuOverdue = new Date(now.getTime() - 15 * 60 * 1000);
    const dhanuSoon = new Date(now.getTime() + 35 * 60 * 1000);
    const dhanuMid = new Date(now.getTime() + 110 * 60 * 1000);
    const dhanuTeardown = new Date(now.getTime() + 360 * 60 * 1000);

    await prisma.event.create({
      data: {
        id: DHANU_YATRA_EVENT_ID,
        name: 'Bargarh Dhanu Yatra',
        type: 'CULTURAL_FESTIVAL',
        venue: 'Bargarh Town (Mathura), Jeera River Bed (Yamuna) & Ambapali (Golak), Bargarh, Odisha',
        startsAt: dhanuStart,
        endsAt: dhanuEnd,
        status: 'LIVE',
        expectedAttendance: 60000,
      },
    });

    for (const z of DHANU_YATRA_ZONES) {
      await prisma.zone.create({
        data: {
          id: z.id,
          eventId: DHANU_YATRA_EVENT_ID,
          name: z.name,
          type: z.type,
          capacity: z.capacity,
          lat: z.lat,
          lng: z.lng,
          currentBand: z.band,
          lastReadingAt: now,
        },
      });
    }

    for (const u of DHANU_YATRA_USERS) {
      await prisma.user.upsert({
        where: { phone: u.phone },
        update: { name: u.name, pinHash, failedLogins: 0, lockedUntil: null },
        create: {
          id: u.id,
          name: u.name,
          phone: u.phone,
          pinHash,
        },
      });

      await prisma.staffAssignment.create({
        data: {
          eventId: DHANU_YATRA_EVENT_ID,
          userId: u.id,
          role: u.role,
          zoneId: u.zoneId,
          onDuty: true,
        },
      });
    }

    // Historical crowd readings per zone for trend charts (12 points over ~55 min)
    const dhanuTrendFactors = [0.40, 0.47, 0.55, 0.62, 0.70, 0.78, 0.85, 0.92, 0.97, 1.01, 1.04, 1.0];
    for (const z of DHANU_YATRA_ZONES) {
      await prisma.crowdReading.createMany({
        data: dhanuTrendFactors.map((factor, idx) => ({
          zoneId: z.id,
          count: Math.max(0, Math.round(z.initCount * factor)),
          source: idx % 3 === 0 ? 'SENSOR' : idx % 2 === 0 ? 'SIMULATED' : 'MANUAL',
          suspect: factor > 0.95,
          recordedAt: new Date(now.getTime() - (dhanuTrendFactors.length - 1 - idx) * 5 * 60 * 1000),
          recordedBy: 'usr_dhanu_operator',
        })),
      });
    }

    const dhanuTasks = [
      // SETUP (11 tasks)
      { zoneId: 'zone_dhanu_kans_durbar', phase: 'SETUP', title: 'Barricade Kansa Durbar viewing arena & rope lanes', description: 'Steel barriers, walkway marshals and clear emergency egress before the durbar scene opens.', dueAt: dhanuStart, status: 'DONE', assigneeId: 'usr_dhanu_zl_durbar', completedAt: dhanuStart, completedBy: 'usr_dhanu_zl_durbar' },
      { zoneId: 'zone_dhanu_rath_route', phase: 'SETUP', title: 'Inspect Kansa Rath wheels, brakes & safety platform', description: 'Verify wooden wheel lashing and actor safety rail before the evening procession.', dueAt: dhanuStart, status: 'DONE', assigneeId: 'usr_dhanu_sec_1', completedAt: dhanuStart, completedBy: 'usr_dhanu_sec_1' },
      { zoneId: 'zone_dhanu_kans_durbar', phase: 'SETUP', title: 'Rig night-scene lighting & generator backup at Ranihat', description: 'Diesel genset fuel at 100% and ATS tested for the night durbar sequence.', dueAt: dhanuStart, status: 'DONE', assigneeId: 'usr_dhanu_sec_3', completedAt: dhanuStart, completedBy: 'usr_dhanu_sec_3' },
      { zoneId: 'zone_dhanu_yamuna_ghat', phase: 'SETUP', title: 'Verify boat, life jackets & riverbank railing at Yamuna Ghat', description: 'Safety check for the Kaliya Dahana episode; riverbed steps roped off.', dueAt: dhanuStart, status: 'DONE', assigneeId: 'usr_dhanu_zl_yamuna', completedAt: dhanuStart, completedBy: 'usr_dhanu_zl_yamuna' },
      { zoneId: 'zone_dhanu_golak', phase: 'SETUP', title: 'Install floodlights & PA system at Golak (Ambapali) arena', description: 'Confirm wireless mic coverage across the Gokul performance arena.', dueAt: dhanuStart, status: 'DONE', assigneeId: 'usr_dhanu_vol_1', completedAt: dhanuStart, completedBy: 'usr_dhanu_vol_1' },
      { zoneId: 'zone_dhanu_medical', phase: 'SETUP', title: 'Stock first-aid kits, ORS & snakebite kit at medical post', description: 'Ambulance standby near Durbar Road with clear ingress corridor.', dueAt: dhanuStart, status: 'DONE', assigneeId: 'usr_dhanu_med_1', completedAt: dhanuStart, completedBy: 'usr_dhanu_med_1' },
      { zoneId: 'zone_dhanu_food', phase: 'SETUP', title: 'Verify LPG valves & ABC extinguishers at Bhoga Stall Street', description: 'All 24 bhoga & food stalls inspected before the evening rush.', dueAt: dhanuStart, status: 'DONE', assigneeId: 'usr_dhanu_vendor_1', completedAt: dhanuStart, completedBy: 'usr_dhanu_vendor_1' },
      { zoneId: 'zone_dhanu_parking', phase: 'SETUP', title: 'Mark parking bays & fire lanes at Pilgrim Parking P1', description: 'Reflective dividers painted; ambulance lane kept clear.', dueAt: dhanuSoon, status: 'DONE', assigneeId: 'usr_dhanu_sec_2', completedAt: dhanuSoon, completedBy: 'usr_dhanu_sec_2' },
      { zoneId: 'zone_dhanu_mathura_gate', phase: 'SETUP', title: 'Mount Mathura Nagari entry signage & queue dividers', description: 'Directional boards for Golak shuttle and Yamuna Ghat route.', dueAt: dhanuSoon, status: 'IN_PROGRESS', assigneeId: 'usr_dhanu_zl_gate' },
      { zoneId: 'zone_dhanu_lost_found', phase: 'SETUP', title: 'Set up Lost & Found desk with PA point at Mathura Chowk', description: 'Tagging supplies and announcement scripts ready for night scenes.', dueAt: dhanuSoon, status: 'TODO', assigneeId: 'usr_dhanu_vol_2' },
      { zoneId: 'zone_dhanu_rath_route', phase: 'SETUP', title: 'Confirm secondary crowd fencing along procession route', description: 'Required before Kansa Rath pulls through the Mathura streets.', dueAt: dhanuOverdue, status: 'TODO', assigneeId: 'usr_dhanu_sec_1' }, // OVERDUE

      // OPERATIONS (12 tasks)
      { zoneId: 'zone_dhanu_kans_durbar', phase: 'OPERATIONS', title: 'Log 15-minute headcounts at Kansa Durbar arena', description: 'Submit counts via Field App; watch for >85% occupancy on climax night.', dueAt: dhanuSoon, status: 'IN_PROGRESS', assigneeId: 'usr_dhanu_zl_durbar' },
      { zoneId: 'zone_dhanu_kans_durbar', phase: 'OPERATIONS', title: 'Manage durbar entry batches ahead of Kansa Vadh climax', description: 'Regulate intake every 10 mins; keep the west aisle clear for cast exit.', dueAt: dhanuSoon, status: 'IN_PROGRESS', assigneeId: 'usr_dhanu_zl_durbar' },
      { zoneId: 'zone_dhanu_yamuna_ghat', phase: 'OPERATIONS', title: 'Deploy safety swimmers & spotting marshals at Yamuna Ghat', description: 'River watch during Kaliya Dahana and Krishna Leela water scenes.', dueAt: dhanuMid, status: 'IN_PROGRESS', assigneeId: 'usr_dhanu_zl_yamuna' },
      { zoneId: 'zone_dhanu_rath_route', phase: 'OPERATIONS', title: 'Monitor Kansa Rath procession for barricade breaches', description: 'Keep spectators behind rope lanes as the rath moves through Mathura streets.', dueAt: dhanuSoon, status: 'IN_PROGRESS', assigneeId: 'usr_dhanu_sec_1' },
      { zoneId: 'zone_dhanu_golak', phase: 'OPERATIONS', title: 'Coordinate Mathura-Golak cast & shuttle movement', description: 'Manage artist convoy timing between Ambapali and Bargarh town.', dueAt: dhanuMid, status: 'TODO', assigneeId: 'usr_dhanu_vol_1' },
      { zoneId: 'zone_dhanu_nagarpali', phase: 'OPERATIONS', title: 'Manage night-seating queue at Nagarpali stage', description: 'Evening queue forms early; keep the walkway to Kalyani point clear.', dueAt: dhanuMid, status: 'TODO', assigneeId: 'usr_dhanu_vol_4' },
      { zoneId: 'zone_dhanu_medical', phase: 'OPERATIONS', title: 'Treat cold-weather & crowd-related walk-ins at medical post', description: 'Log all night cases; arrange ambulance transfer if needed.', dueAt: dhanuMid, status: 'TODO', assigneeId: 'usr_dhanu_med_1' },
      { zoneId: 'zone_dhanu_water', phase: 'OPERATIONS', title: 'Refill drinking water dispensers at Kalyani Point', description: 'Waiting on tanker refill at Durbar Road east end.', dueAt: dhanuOverdue, status: 'IN_PROGRESS', assigneeId: 'usr_dhanu_vol_3' }, // OVERDUE
      { zoneId: 'zone_dhanu_parking', phase: 'OPERATIONS', title: 'Direct pilgrim buses into Parking P1 & overflow lot', description: 'Keep the fire lane clear; guide overflow toward the Jeera bridge road.', dueAt: dhanuSoon, status: 'IN_PROGRESS', assigneeId: 'usr_dhanu_zl_parking' },
      { zoneId: 'zone_dhanu_lost_found', phase: 'OPERATIONS', title: 'Run lost-child PA announcements at Mathura Chowk', description: 'Reunite separated families during procession peak hours.', dueAt: dhanuMid, status: 'TODO', assigneeId: 'usr_dhanu_vol_2' },
      { zoneId: 'zone_dhanu_fire', phase: 'OPERATIONS', title: 'Conduct fire watch rounds along Bhoga Street & durbar', description: 'Hourly patrol for open flames near stalls and halogen rigs.', dueAt: dhanuMid, status: 'TODO', assigneeId: 'usr_dhanu_sec_2' },
      { zoneId: 'zone_dhanu_vip', phase: 'OPERATIONS', title: 'Escort district dignitaries to durbar viewing gallery', description: 'Verify VIP pass list with the Bargarh district culture office.', dueAt: dhanuMid, status: 'TODO', assigneeId: 'usr_dhanu_sec_3' },

      // TEARDOWN (6 tasks)
      { zoneId: 'zone_dhanu_rath_route', phase: 'TEARDOWN', title: 'Secure Kansa Rath & store props after final procession', description: 'Park the rath at Ranihat compound and inventory rope & wheel gear.', dueAt: dhanuTeardown, status: 'TODO', assigneeId: 'usr_dhanu_sec_1' },
      { zoneId: 'zone_dhanu_mathura_gate', phase: 'TEARDOWN', title: 'Clear barricades & signage from Mathura streets', description: 'Remove queue dividers and fold steel barricades after night scenes.', dueAt: dhanuTeardown, status: 'TODO', assigneeId: 'usr_dhanu_zl_gate' },
      { zoneId: 'zone_dhanu_yamuna_ghat', phase: 'TEARDOWN', title: 'Restore Yamuna Ghat riverbed & remove temp structures', description: 'Clear roped steps, railings and leftover props from the riverbank.', dueAt: dhanuTeardown, status: 'TODO', assigneeId: 'usr_dhanu_zl_yamuna' },
      { zoneId: 'zone_dhanu_medical', phase: 'TEARDOWN', title: 'Pack up medical post & hand over stock to Bargarh hospital', description: 'Reconcile first-aid and ORS inventory with the district health office.', dueAt: dhanuTeardown, status: 'TODO', assigneeId: 'usr_dhanu_med_1' },
      { zoneId: 'zone_dhanu_vip', phase: 'TEARDOWN', title: 'Dismantle VIP viewing gallery & return protocol items', description: 'Pack seating, signage and water; return culture office materials.', dueAt: dhanuTeardown, status: 'TODO', assigneeId: 'usr_dhanu_sec_3' },
      { zoneId: null, phase: 'TEARDOWN', title: 'Final shift-handover briefing with all Dhanu Yatra zone leads', description: 'Compile incident summary, lost-and-found and headcount report.', dueAt: dhanuTeardown, status: 'TODO', assigneeId: 'usr_dhanu_operator' },
    ];

    for (const t of dhanuTasks) {
      await prisma.task.create({
        data: {
          eventId: DHANU_YATRA_EVENT_ID,
          zoneId: t.zoneId,
          phase: t.phase,
          title: t.title,
          description: t.description,
          dueAt: t.dueAt,
          status: t.status,
          assigneeId: t.assigneeId,
          completedAt: t.completedAt ?? null,
          completedBy: t.completedBy ?? null,
        },
      });
    }

    const dhanuAckDue = new Date(now.getTime() + 5 * 60 * 1000);
    const dhanuResolveDue = new Date(now.getTime() + 25 * 60 * 1000);

    await prisma.incident.create({
      data: {
        id: 'inc_dhanu_durbar_surge',
        eventId: DHANU_YATRA_EVENT_ID,
        zoneId: 'zone_dhanu_kans_durbar',
        type: 'CROWD_SURGE',
        severity: 'SEV1',
        status: 'OPEN',
        title: 'Kansa Durbar arena packed ahead of Kansa Vadh climax scene',
        description: 'Climax-night crowd pressing toward the durbar stage; west aisle is compressing — hold intake and open overflow viewing.',
        assignedTeam: 'SECURITY',
        reporterId: 'usr_dhanu_vol_4',
        assigneeId: 'usr_dhanu_sec_1',
        ackDueAt: dhanuAckDue,
        resolveDueAt: dhanuResolveDue,
        events: {
          create: [
            {
              actorId: 'usr_dhanu_vol_4',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Reported surge pressure at the durbar west aisle before the climax scene.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_dhanu_boat_lean',
        eventId: DHANU_YATRA_EVENT_ID,
        zoneId: 'zone_dhanu_yamuna_ghat',
        type: 'EQUIPMENT_FAILURE',
        severity: 'SEV2',
        status: 'IN_PROGRESS',
        title: 'Country boat leaning during Kaliya Dahana episode at Yamuna Ghat',
        description: 'Boat listing to one side mid-episode; cast moved to the shallow steps while the river team rebalances ballast.',
        assignedTeam: 'SECURITY',
        reporterId: 'usr_dhanu_zl_yamuna',
        assigneeId: 'usr_dhanu_sec_1',
        ackDueAt: dhanuAckDue,
        resolveDueAt: dhanuResolveDue,
        ackedAt: new Date(now.getTime() - 8 * 60 * 1000),
        events: {
          create: [
            {
              actorId: 'usr_dhanu_zl_yamuna',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Reported boat lean during the Kaliya Dahana episode.' }),
            },
            {
              actorId: 'usr_dhanu_sec_1',
              kind: 'ACKED',
              payload: JSON.stringify({ note: 'Cast moved to safety; river team rebalancing ballast and checking moorings.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_dhanu_lost_child',
        eventId: DHANU_YATRA_EVENT_ID,
        zoneId: 'zone_dhanu_rath_route',
        type: 'LOST_PERSON',
        severity: 'SEV2',
        status: 'ACKNOWLEDGED',
        title: 'Lost child reported near Kansa Rath procession route',
        description: '6-year-old separated from parents as the rath passed Mathura Chowk; last seen near rope-lane volunteers.',
        assignedTeam: 'ZONE_LEAD',
        reporterId: 'usr_dhanu_vol_3',
        assigneeId: 'usr_dhanu_zl_gate',
        ackDueAt: new Date(now.getTime() + 3 * 60 * 1000),
        resolveDueAt: new Date(now.getTime() + 15 * 60 * 1000),
        ackedAt: new Date(now.getTime() - 2 * 60 * 1000),
        events: {
          create: [
            {
              actorId: 'usr_dhanu_vol_3',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Reported missing child at the procession route help point.' }),
            },
            {
              actorId: 'usr_dhanu_zl_gate',
              kind: 'ACKED',
              payload: JSON.stringify({ note: 'Deployed 2 volunteers to search rope lanes and started PA announcements.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_dhanu_medical_cold',
        eventId: DHANU_YATRA_EVENT_ID,
        zoneId: 'zone_dhanu_nagarpali',
        type: 'MEDICAL',
        severity: 'SEV3',
        status: 'IN_PROGRESS',
        title: 'Elderly devotee feeling unwell in night crowd at Nagarpali stage',
        description: 'Elderly spectator dizzy in the cold during the late-night scene; moved to the heated first-aid point and given warm fluids.',
        assignedTeam: 'MEDICAL',
        reporterId: 'usr_dhanu_med_1',
        assigneeId: 'usr_dhanu_med_1',
        ackDueAt: new Date(now.getTime() + 8 * 60 * 1000),
        resolveDueAt: new Date(now.getTime() + 30 * 60 * 1000),
        ackedAt: new Date(now.getTime() - 9 * 60 * 1000),
        events: {
          create: [
            {
              actorId: 'usr_dhanu_med_1',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Cold-related walk-in admitted from Nagarpali night crowd.' }),
            },
            {
              actorId: 'usr_dhanu_med_1',
              kind: 'STATUS_CHANGED',
              payload: JSON.stringify({ status: 'IN_PROGRESS', note: 'Warming, vitals stable; monitoring under observation.' }),
            },
          ],
        },
      },
    });

    // SEV-1 (resolved): Barricade breach at Mathura Nagari main entry
    await prisma.incident.create({
      data: {
        id: 'inc_dhanu_gate_breach',
        eventId: DHANU_YATRA_EVENT_ID,
        zoneId: 'zone_dhanu_mathura_gate',
        type: 'CROWD_SURGE',
        severity: 'SEV1',
        status: 'RESOLVED',
        escalated: true,
        escalationLevel: 1,
        title: 'Barricade breach at Mathura Nagari main entry gate',
        description: 'Devotee crowd pushed past entry barricade lane 1 during the evening durbar rush; gate temporarily held.',
        assignedTeam: 'SECURITY',
        reporterId: 'usr_dhanu_zl_gate',
        assigneeId: 'usr_dhanu_sec_1',
        reportedAt: new Date(now.getTime() - 65 * 60 * 1000),
        ackDueAt: new Date(now.getTime() - 50 * 60 * 1000),
        resolveDueAt: new Date(now.getTime() - 20 * 60 * 1000),
        ackedAt: new Date(now.getTime() - 58 * 60 * 1000),
        resolvedAt: new Date(now.getTime() - 22 * 60 * 1000),
        resolutionNote: 'Barricade reinforced, entry batches slowed, crowd redistributed to the Bargaon side gate.',
        events: {
          create: [
            {
              actorId: 'usr_dhanu_zl_gate',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Barricade breach reported at Mathura Nagari entry lane 1.' }),
            },
            {
              actorId: 'usr_dhanu_sec_1',
              kind: 'STATUS_CHANGED',
              payload: JSON.stringify({ status: 'IN_PROGRESS', note: 'Gate held; marshals rebuilding the barricade line.' }),
            },
            {
              actorId: 'usr_dhanu_sec_1',
              kind: 'RESOLVED',
              payload: JSON.stringify({ note: 'Entry reopened with slowed batches; crowd redistributed to side gate.' }),
            },
          ],
        },
      },
    });

    await prisma.incident.create({
      data: {
        id: 'inc_dhanu_food_power',
        eventId: DHANU_YATRA_EVENT_ID,
        zoneId: 'zone_dhanu_food',
        type: 'POWER_FAILURE',
        severity: 'SEV2',
        status: 'ACKNOWLEDGED',
        title: 'Generator overload trip at Bhoga & Food Stall Street',
        description: 'Shared genset tripped on stall overload; stalls 9-16 dark, electrician rebalancing load across phases.',
        assignedTeam: 'VENDOR_COORD',
        reporterId: 'usr_dhanu_vol_3',
        assigneeId: 'usr_dhanu_vendor_1',
        ackDueAt: new Date(now.getTime() + 6 * 60 * 1000),
        resolveDueAt: new Date(now.getTime() + 28 * 60 * 1000),
        ackedAt: new Date(now.getTime() - 4 * 60 * 1000),
        events: {
          create: [
            {
              actorId: 'usr_dhanu_vol_3',
              kind: 'CREATED',
              payload: JSON.stringify({ note: 'Reported blackout across stalls 9-16 at Bhoga Street.' }),
            },
            {
              actorId: 'usr_dhanu_vendor_1',
              kind: 'ACKED',
              payload: JSON.stringify({ note: 'Electrician rebalancing genset load; stall lighting on backup inverter.' }),
            },
          ],
        },
      },
    });

    await prisma.alert.createMany({
      data: [
        { eventId: DHANU_YATRA_EVENT_ID, zoneId: 'zone_dhanu_kans_durbar', kind: 'CROWD_WARN', severity: 'WARN', message: 'Kansa Durbar Arena reached 82% capacity (8,200 / 10,000) ahead of the Kansa Vadh climax scene.', createdAt: new Date(now.getTime() - 88 * 60 * 1000) },
        { eventId: DHANU_YATRA_EVENT_ID, zoneId: 'zone_dhanu_mathura_gate', incidentId: 'inc_dhanu_gate_breach', kind: 'INCIDENT_SEV1', severity: 'CRITICAL', message: 'SEV1 barricade breach at Mathura Nagari main entry — gate held, crowd redistributed.', createdAt: new Date(now.getTime() - 62 * 60 * 1000) },
        { eventId: DHANU_YATRA_EVENT_ID, zoneId: 'zone_dhanu_parking', kind: 'CROWD_WARN', severity: 'WARN', message: 'Pilgrim Parking P1 at 80% capacity (2,400 / 3,000); overflow directed to the Jeera bridge road lot.', createdAt: new Date(now.getTime() - 55 * 60 * 1000) },
        { eventId: DHANU_YATRA_EVENT_ID, zoneId: 'zone_dhanu_rath_route', kind: 'CROWD_WARN', severity: 'WARN', message: 'Kansa Rath Procession Route at 82% capacity (9,800 / 12,000) as the rath crosses Mathura Chowk.', createdAt: new Date(now.getTime() - 42 * 60 * 1000) },
        { eventId: DHANU_YATRA_EVENT_ID, zoneId: 'zone_dhanu_yamuna_ghat', incidentId: 'inc_dhanu_boat_lean', kind: 'INCIDENT_SEV2', severity: 'CRITICAL', message: 'SEV2 equipment failure at Yamuna Ghat — boat rebalancing in progress, cast moved to safety.', createdAt: new Date(now.getTime() - 30 * 60 * 1000) },
        { eventId: DHANU_YATRA_EVENT_ID, zoneId: 'zone_dhanu_medical', kind: 'MEDICAL', severity: 'WARN', message: 'First Aid Post at 38% patient load — cold-weather walk-ins rising after nightfall.', createdAt: new Date(now.getTime() - 26 * 60 * 1000) },
        { eventId: DHANU_YATRA_EVENT_ID, zoneId: 'zone_dhanu_vip', kind: 'INFO', severity: 'INFO', message: 'District dignitaries arrived; escorted to the durbar viewing gallery.', createdAt: new Date(now.getTime() - 18 * 60 * 1000) },
        { eventId: DHANU_YATRA_EVENT_ID, zoneId: 'zone_dhanu_food', incidentId: 'inc_dhanu_food_power', kind: 'INCIDENT_SEV2', severity: 'CRITICAL', message: 'SEV2 power failure at Bhoga & Food Stall Street — stalls 9-16 on backup power.', createdAt: new Date(now.getTime() - 12 * 60 * 1000) },
        { eventId: DHANU_YATRA_EVENT_ID, zoneId: 'zone_dhanu_kans_durbar', incidentId: 'inc_dhanu_durbar_surge', kind: 'INCIDENT_SEV1', severity: 'CRITICAL', message: 'SEV1 crowd surge at Kansa Durbar Arena — intake hold ordered before the climax scene.', createdAt: new Date(now.getTime() - 5 * 60 * 1000) },
      ],
    });

    await prisma.broadcast.createMany({
      data: [
        {
          eventId: DHANU_YATRA_EVENT_ID,
          sentBy: 'usr_dhanu_director',
          audience: 'ALL',
          message: 'Bargarh Dhanu Yatra Operations LIVE: Kansa Vadh climax scenes tonight at Ranihat. All volunteers report zone headcounts every 15 mins.',
        },
        {
          eventId: DHANU_YATRA_EVENT_ID,
          sentBy: 'usr_dhanu_operator',
          audience: 'ROLE:SECURITY',
          message: 'Security marshals: keep rope lanes tight along the Kansa Rath route and watch for breaches near Mathura Chowk.',
        },
        {
          eventId: DHANU_YATRA_EVENT_ID,
          sentBy: 'usr_dhanu_operator',
          audience: 'ZONE:zone_dhanu_kans_durbar',
          message: 'Durbar zone teams: hold west-aisle intake for 5 minutes while the surge clears; overflow viewing opens on the east bank.',
        },
        {
          eventId: DHANU_YATRA_EVENT_ID,
          sentBy: 'usr_dhanu_med_1',
          audience: 'ALL',
          message: 'Medical advisory: night temperatures dropping — direct cold or dizzy attendees to the heated first-aid point near Durbar Road.',
        },
      ],
    });

    await prisma.auditLog.create({
      data: {
        eventId: DHANU_YATRA_EVENT_ID,
        actorId: 'usr_dhanu_director',
        action: 'event.seeded',
        entity: 'Event',
        entityId: DHANU_YATRA_EVENT_ID,
        before: null,
        after: JSON.stringify({
          name: 'Bargarh Dhanu Yatra',
          zones: DHANU_YATRA_ZONES.length,
          staff: DHANU_YATRA_USERS.length,
          tasks: dhanuTasks.length,
        }),
      },
    });

    // Additional audit log entries across entities for a richer audit trail
    await prisma.auditLog.createMany({
      data: [
        { eventId: DHANU_YATRA_EVENT_ID, actorId: 'usr_dhanu_zl_durbar', action: 'zone.created', entity: 'Zone', entityId: 'zone_dhanu_kans_durbar', before: null, after: JSON.stringify({ name: 'Kansa Durbar Arena (Ranihat)', capacity: 10000 }) },
        { eventId: DHANU_YATRA_EVENT_ID, actorId: 'usr_dhanu_zl_yamuna', action: 'zone.created', entity: 'Zone', entityId: 'zone_dhanu_yamuna_ghat', before: null, after: JSON.stringify({ name: 'Yamuna Ghat (Jeera River Bed)', capacity: 9000 }) },
        { eventId: DHANU_YATRA_EVENT_ID, actorId: 'usr_dhanu_zl_parking', action: 'zone.created', entity: 'Zone', entityId: 'zone_dhanu_parking', before: null, after: JSON.stringify({ name: 'Bargarh Pilgrim Parking P1', capacity: 3000 }) },
        { eventId: DHANU_YATRA_EVENT_ID, actorId: 'usr_dhanu_operator', action: 'staff.created', entity: 'StaffAssignment', entityId: 'usr_dhanu_sec_1', before: null, after: JSON.stringify({ userId: 'usr_dhanu_sec_1', role: 'SECURITY', zoneId: 'zone_dhanu_rath_route' }) },
        { eventId: DHANU_YATRA_EVENT_ID, actorId: 'usr_dhanu_operator', action: 'staff.created', entity: 'StaffAssignment', entityId: 'usr_dhanu_vol_2', before: null, after: JSON.stringify({ userId: 'usr_dhanu_vol_2', role: 'VOLUNTEER', zoneId: 'zone_dhanu_lost_found' }) },
        { eventId: DHANU_YATRA_EVENT_ID, actorId: 'usr_dhanu_zl_durbar', action: 'task.created', entity: 'Task', entityId: 'barricade-kans-durbar', before: null, after: JSON.stringify({ title: 'Barricade Kansa Durbar viewing arena & rope lanes', phase: 'SETUP', status: 'DONE' }) },
        { eventId: DHANU_YATRA_EVENT_ID, actorId: 'usr_dhanu_med_1', action: 'task.completed', entity: 'Task', entityId: 'stock-dhanu-first-aid', before: JSON.stringify({ status: 'IN_PROGRESS' }), after: JSON.stringify({ status: 'DONE' }) },
        { eventId: DHANU_YATRA_EVENT_ID, actorId: 'usr_dhanu_zl_gate', action: 'incident.created', entity: 'Incident', entityId: 'inc_dhanu_gate_breach', before: null, after: JSON.stringify({ severity: 'SEV1', title: 'Barricade breach at Mathura Nagari main entry gate' }) },
        { eventId: DHANU_YATRA_EVENT_ID, actorId: 'usr_dhanu_zl_gate', action: 'incident.escalated', entity: 'Incident', entityId: 'inc_dhanu_gate_breach', before: JSON.stringify({ escalationLevel: 0 }), after: JSON.stringify({ escalationLevel: 1 }) },
        { eventId: DHANU_YATRA_EVENT_ID, actorId: 'usr_dhanu_director', action: 'broadcast.sent', entity: 'Broadcast', entityId: 'dhanu-broadcast-1', before: null, after: JSON.stringify({ audience: 'ALL', message: 'Bargarh Dhanu Yatra Operations LIVE' }) },
      ],
    });
  }

  // Ensure cross-event directors & operators have access to all events
  const crossEventUsers = [
    { id: 'usr_soa_director', name: 'Keshab Padhan', phone: '+918984052717', role: 'EVENT_DIRECTOR' },
    { id: 'usr_soa_operator', name: 'Anuska Singh', phone: '+917978786850', role: 'COMMAND_OPERATOR' },
    { id: 'usr_director', name: 'Dr. Pradeep Mohanty', phone: '+919861000001', role: 'EVENT_DIRECTOR' },
    { id: 'usr_operator', name: 'Kn0t', phone: '+919861000002', role: 'COMMAND_OPERATOR' },
    { id: 'usr_dhanu_director', name: 'Prasanna Kumar Dash', phone: '+919861000060', role: 'EVENT_DIRECTOR' },
    { id: 'usr_dhanu_operator', name: 'Sasmita Agrawal', phone: '+919861000061', role: 'COMMAND_OPERATOR' },
  ];
  const allEvents = await prisma.event.findMany({ select: { id: true } });
  for (const cu of crossEventUsers) {
    const userRow = await prisma.user.upsert({
      where: { phone: cu.phone },
      update: { name: cu.name, pinHash, failedLogins: 0, lockedUntil: null },
      create: { id: cu.id, name: cu.name, phone: cu.phone, pinHash },
    });
    for (const ev of allEvents) {
      const existingAssignment = await prisma.staffAssignment.findFirst({
        where: { eventId: ev.id, userId: userRow.id },
      });
      if (!existingAssignment) {
        await prisma.staffAssignment.create({
          data: {
            eventId: ev.id,
            userId: userRow.id,
            role: cu.role,
            zoneId: null,
            onDuty: true,
          },
        });
      }
    }
  }
}

// Execute when run directly via `tsx prisma/seed.ts`
const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].endsWith('seed.ts');

if (isDirectRun) {
  const client = new PrismaClient();
  seedDatabase(client)
    .then(async () => {
      console.log('Seeded 4 demo events: Bhubaneswar Cultural Festival, SOA ITER Fest, Puri Rath Yatra & Bargarh Dhanu Yatra.');
      await client.$disconnect();
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await client.$disconnect();
      process.exit(1);
    });
}

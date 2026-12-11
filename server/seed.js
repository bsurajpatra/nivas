/**
 * Idempotent database seed script for the Nivas backend.
 * Connects to MongoDB Atlas strictly via env.mongoUri (no fallback URIs) and populates
 * initial flats, role accounts, amenities, bookings, tickets, visitor passes, dues, and notices.
 *
 * Dependencies: ./config/env.js, mongoose, bcryptjs, and domain Mongoose models.
 */
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { env } from "./config/env.js";

import Flat from "./modules/auth/models/Flat.js";
import User from "./modules/auth/models/User.js";
import Amenity from "./modules/bookings/models/Amenity.js";
import Booking from "./modules/bookings/models/Booking.js";
import Ticket from "./modules/tickets/models/Ticket.js";
import VisitorPass from "./modules/visitors/models/VisitorPass.js";
import Due from "./modules/dues/models/Due.js";
import Notice from "./modules/notices/models/Notice.js";

const DEMO_PASSWORD = "Password123!";
const BCRYPT_SALT_ROUNDS = 10;

const FLATS_SEED = [
  { block: "A", flatNumber: "A-101", ownerName: "Aarav Mehta", occupancyStatus: "Owner Occupied" },
  { block: "A", flatNumber: "A-102", ownerName: "Priya Nair", occupancyStatus: "Owner Occupied" },
  { block: "A", flatNumber: "A-201", ownerName: "Rohan Kulkarni", occupancyStatus: "Owner Occupied" },
  { block: "B", flatNumber: "B-101", ownerName: "Sneha Iyer", occupancyStatus: "Owner Occupied" },
  { block: "B", flatNumber: "B-202", ownerName: "Vikram Joshi", occupancyStatus: "Owner Occupied" },
  { block: "B", flatNumber: "B-302", ownerName: "Ananya Deshmukh", occupancyStatus: "Owner Occupied" },
];

const AMENITIES_SEED = [
  {
    name: "Badminton Court",
    description: "Indoor synthetic court in the sports pavilion.",
    openHour: 6,
    closeHour: 22,
    slotDurationMins: 60,
    maxBookingsPerFlatPerWeek: 3,
    audienceVisibility: "all_residents",
    listingVisibility: "active",
  },
  {
    name: "Clubhouse Hall",
    description: "Multipurpose resident hall for gatherings and events.",
    openHour: 8,
    closeHour: 22,
    slotDurationMins: 120,
    maxBookingsPerFlatPerWeek: 1,
    audienceVisibility: "all_residents",
    listingVisibility: "active",
  },
  {
    name: "Swimming Pool",
    description: "Temperature-regulated lap pool with lifeguard hours.",
    openHour: 6,
    closeHour: 20,
    slotDurationMins: 60,
    maxBookingsPerFlatPerWeek: 4,
    audienceVisibility: "all_residents",
    listingVisibility: "active",
  },
];

/**
 * Upserts a document using $setOnInsert so repeated `npm run seed` runs never
 * duplicate rows, trigger unique-index collisions, or overwrite live mutations.
 */
async function upsertOnce(Model, filter, doc) {
  return Model.findOneAndUpdate(
    filter,
    { $setOnInsert: doc },
    {
      upsert: true,
      returnDocument: "after",
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );
}

async function seedDatabase() {
  await mongoose.connect(env.mongoUri);
  console.log("Connected to MongoDB Atlas for seeding.");

  // 1. Seed Flats (keyed on compound unique index { block, flatNumber })
  const flatMap = new Map();
  for (const flatData of FLATS_SEED) {
    const flatDoc = await upsertOnce(
      Flat,
      { block: flatData.block, flatNumber: flatData.flatNumber },
      flatData
    );
    flatMap.set(flatData.flatNumber, flatDoc);
  }

  const flatA101 = flatMap.get("A-101");
  const flatA102 = flatMap.get("A-102");
  const flatB101 = flatMap.get("B-101");

  // 2. Seed Demo Role Accounts
  // Hash explicitly here because findOneAndUpdate bypasses Mongoose pre-save hooks.
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_SALT_ROUNDS);

  const usersSeed = [
    {
      name: "Aarav Mehta",
      email: "resident@nivas.app",
      passwordHash,
      role: "resident",
      flatId: flatA101._id,
    },
    {
      name: "Kavita Sharma",
      email: "admin@nivas.app",
      passwordHash,
      role: "admin",
      flatId: null,
    },
    {
      name: "Suresh Patil",
      email: "tech@nivas.app",
      passwordHash,
      role: "technician",
      flatId: null,
    },
    {
      name: "Rajesh Singh",
      email: "guard@nivas.app",
      passwordHash,
      role: "guard",
      flatId: null,
    },
  ];

  const userMap = new Map();
  for (const userData of usersSeed) {
    const userDoc = await upsertOnce(
      User,
      { email: userData.email },
      userData
    );
    userMap.set(userData.email, userDoc);
  }

  const residentUser = userMap.get("resident@nivas.app");
  const adminUser = userMap.get("admin@nivas.app");
  const techUser = userMap.get("tech@nivas.app");

  // 3. Seed Amenities (and backfill split visibility fields on legacy records if missing)
  const amenityMap = new Map();
  for (const amenityData of AMENITIES_SEED) {
    const amenityDoc = await upsertOnce(
      Amenity,
      { name: amenityData.name },
      amenityData
    );
    await Amenity.updateOne(
      {
        _id: amenityDoc._id,
        $or: [
          { audienceVisibility: { $exists: false } },
          { listingVisibility: { $exists: false } },
        ],
      },
      {
        $set: {
          audienceVisibility: amenityData.audienceVisibility,
          listingVisibility: amenityData.listingVisibility,
        },
      }
    );
    amenityMap.set(amenityData.name, amenityDoc);
  }

  const badmintonCourt = amenityMap.get("Badminton Court");

  // 4. Seed Sample Booking for Flat A-101
  // Check by flatId + amenityId + startTime + status so re-seeding across dates stays idempotent.
  const todayIso = new Date().toISOString().slice(0, 10);
  const existingBooking = await Booking.findOne({
    flatId: flatA101._id,
    amenityId: badmintonCourt._id,
    startTime: "07:00",
    status: "confirmed",
  });
  if (!existingBooking) {
    await Booking.create({
      amenityId: badmintonCourt._id,
      flatId: flatA101._id,
      bookedBy: residentUser._id,
      date: todayIso,
      startTime: "07:00",
      endTime: "08:00",
      status: "confirmed",
    });
  }

  // 5. Seed Maintenance Tickets across workflow stages: Open -> Assigned -> In Progress -> Resolved
  const now = new Date();
  const hoursAgo = (h) => new Date(now.getTime() - h * 60 * 60 * 1000);
  const hoursFromNow = (h) => new Date(now.getTime() + h * 60 * 60 * 1000);

  const ticketsSeed = [
    {
      title: "Balcony drain blockage",
      category: "Plumbing",
      description: "Rainwater accumulates near the utility balcony outlet.",
      flatId: flatA101._id,
      createdBy: residentUser._id,
      assignedTo: null,
      status: "Open",
      timeline: [
        {
          status: "Open",
          note: "Ticket raised by resident",
          updatedBy: residentUser._id,
          timestamp: hoursAgo(2),
        },
      ],
    },
    {
      title: "Corridor sensor light flickering",
      category: "Electrical",
      description: "Motion-activated LED outside A-101 flickers continuously.",
      flatId: flatA101._id,
      createdBy: residentUser._id,
      assignedTo: techUser._id,
      status: "Assigned",
      timeline: [
        {
          status: "Open",
          note: "Ticket raised by resident",
          updatedBy: residentUser._id,
          timestamp: hoursAgo(8),
        },
        {
          status: "Assigned",
          note: "Assigned to technician Suresh Patil",
          updatedBy: adminUser._id,
          timestamp: hoursAgo(6),
        },
      ],
    },
    {
      title: "Kitchen sink mixer valve leak",
      category: "Plumbing",
      description: "Slow drip under the kitchen counter when hot water tap opens.",
      flatId: flatA102._id,
      createdBy: residentUser._id,
      assignedTo: techUser._id,
      status: "In Progress",
      timeline: [
        {
          status: "Open",
          note: "Ticket raised",
          updatedBy: residentUser._id,
          timestamp: hoursAgo(24),
        },
        {
          status: "Assigned",
          note: "Assigned to technician",
          updatedBy: adminUser._id,
          timestamp: hoursAgo(20),
        },
        {
          status: "In Progress",
          note: "Replacement cartridge inspection underway",
          updatedBy: techUser._id,
          timestamp: hoursAgo(4),
        },
      ],
    },
    {
      title: "Main door intercom buzzer muffled",
      category: "Electrical",
      description: "Lobby intercom audio is faint inside A-101.",
      flatId: flatA101._id,
      createdBy: residentUser._id,
      assignedTo: techUser._id,
      status: "Resolved",
      timeline: [
        {
          status: "Open",
          note: "Ticket raised by resident",
          updatedBy: residentUser._id,
          timestamp: hoursAgo(48),
        },
        {
          status: "Assigned",
          note: "Assigned to technician",
          updatedBy: adminUser._id,
          timestamp: hoursAgo(44),
        },
        {
          status: "In Progress",
          note: "Opened intercom panel",
          updatedBy: techUser._id,
          timestamp: hoursAgo(36),
        },
        {
          status: "Resolved",
          note: "Replaced loose speaker terminal and tested lobby call.",
          updatedBy: techUser._id,
          timestamp: hoursAgo(30),
        },
      ],
    },
  ];

  for (const ticketData of ticketsSeed) {
    await upsertOnce(
      Ticket,
      { title: ticketData.title, flatId: ticketData.flatId },
      ticketData
    );
  }

  // 6. Seed Visitor Passes (Expected & Checked In)
  const visitorPassesSeed = [
    {
      flatId: flatA101._id,
      createdBy: residentUser._id,
      visitorName: "Rohan Verma",
      visitorType: "Delivery",
      passCode: "482910",
      validFrom: hoursAgo(1),
      validUntil: hoursFromNow(11),
      status: "Expected",
    },
    {
      flatId: flatA101._id,
      createdBy: residentUser._id,
      visitorName: "Neha Kapoor",
      visitorType: "Guest",
      passCode: "739204",
      validFrom: hoursAgo(2),
      validUntil: hoursFromNow(10),
      checkInAt: hoursAgo(1),
      status: "Checked In",
    },
  ];

  for (const passData of visitorPassesSeed) {
    await upsertOnce(
      VisitorPass,
      { passCode: passData.passCode },
      passData
    );
  }

  // 7. Seed Monthly Maintenance Dues (Pending & Paid)
  const duesSeed = [
    {
      flatId: flatA101._id,
      billingMonth: "2026-12",
      amount: 3500,
      status: "Pending",
    },
    {
      flatId: flatA101._id,
      billingMonth: "2026-11",
      amount: 3500,
      status: "Paid",
      paidAt: new Date("2026-11-10T10:30:00Z"),
      transactionRef: "TXN-202611-A101",
    },
    {
      flatId: flatB101._id,
      billingMonth: "2026-12",
      amount: 4200,
      status: "Pending",
    },
  ];

  for (const dueData of duesSeed) {
    await upsertOnce(
      Due,
      { flatId: dueData.flatId, billingMonth: dueData.billingMonth },
      dueData
    );
  }

  // 8. Seed Society Notices (society-wide defaults + split visibility fields)
  const noticesSeed = [
    {
      title: "Overhead Water Tank Cleaning Schedule",
      body: "Water supply will remain paused in Tower A & B on Sunday between 10:00 AM and 1:00 PM for quarterly tank sanitization.",
      category: "Maintenance",
      pinned: true,
      audienceVisibility: "all_society",
      listingVisibility: "published",
      createdBy: adminUser._id,
    },
    {
      title: "Winter Community Cultural Evening",
      body: "Join neighbors at the Clubhouse Hall this Saturday at 6:30 PM for tea and acoustic music.",
      category: "General",
      pinned: false,
      audienceVisibility: "all_society",
      listingVisibility: "published",
      createdBy: adminUser._id,
    },
  ];

  for (const noticeData of noticesSeed) {
    const noticeDoc = await upsertOnce(Notice, { title: noticeData.title }, noticeData);
    await Notice.updateOne(
      {
        _id: noticeDoc._id,
        $or: [
          { audienceVisibility: { $exists: false } },
          { listingVisibility: { $exists: false } },
        ],
      },
      {
        $set: {
          audienceVisibility: noticeData.audienceVisibility,
          listingVisibility: noticeData.listingVisibility,
        },
      }
    );
  }

  // 9. Print seeded counts & demo credentials summary
  const [
    flatCount,
    userCount,
    amenityCount,
    bookingCount,
    ticketCount,
    visitorCount,
    dueCount,
    noticeCount,
  ] = await Promise.all([
    Flat.countDocuments(),
    User.countDocuments(),
    Amenity.countDocuments(),
    Booking.countDocuments(),
    Ticket.countDocuments(),
    VisitorPass.countDocuments(),
    Due.countDocuments(),
    Notice.countDocuments(),
  ]);

  console.log("\n=== Nivas Seed Summary ===");
  console.log(
    `Counts -> Flats: ${flatCount}, Users: ${userCount}, Amenities: ${amenityCount}, Bookings: ${bookingCount}, Tickets: ${ticketCount}, VisitorPasses: ${visitorCount}, Dues: ${dueCount}, Notices: ${noticeCount}`
  );
  console.log("\nDemo Login Credentials (password for all: Password123!):");
  console.log("  Resident   : resident@nivas.app  (Flat A-101)");
  console.log("  Admin      : admin@nivas.app");
  console.log("  Technician : tech@nivas.app");
  console.log("  Guard      : guard@nivas.app");
  console.log("\nSample Visitor Gate Codes: 482910 (Expected), 739204 (Checked In)\n");
}

try {
  await seedDatabase();
} catch (err) {
  console.error("Seed failed:", err);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
  console.log("MongoDB connection closed.");
}

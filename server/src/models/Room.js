const mongoose = require('mongoose');

const FLAT_TYPES = [
  'studio',
  '1bhk',
  '2bhk',
  '3bhk',
  '4bhk',
  'penthouse',
  'other',
  // legacy PG values still readable/writable for existing data
  'single',
  'double',
  'triple',
  'quad',
  'dorm',
];

const roomSchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    property: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property',
      required: true,
      index: true,
    },
    floor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Floor',
      required: true,
      index: true,
    },
    /** Flat / house number within the building (e.g. 101, A-2) */
    roomNumber: { type: String, required: true, trim: true },
    roomType: {
      type: String,
      enum: FLAT_TYPES,
      default: '2bhk',
    },
    /** Always 1 for apartments (one household per flat). Kept for occupancy slot. */
    capacity: { type: Number, required: true, min: 1, default: 1 },
    rentType: {
      type: String,
      enum: ['per_bed', 'per_room'],
      default: 'per_room',
    },
    rentAmount: { type: Number, required: true, min: 0 },
    description: String,
    amenities: [{ type: String, trim: true }],
    images: [
      {
        url: String,
        key: String,
        caption: String,
      },
    ],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

roomSchema.index({ property: 1, roomNumber: 1 }, { unique: true });

module.exports = mongoose.model('Room', roomSchema);
module.exports.FLAT_TYPES = FLAT_TYPES;

const mongoose = require('mongoose');

const RELATIONS = [
  'spouse',
  'child',
  'parent',
  'sibling',
  'relative',
  'partner',
  'other',
];

/**
 * Co-residents on a flat. Rent / login stay with the primary tenant.
 */
const householdMemberSchema = new mongoose.Schema(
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
    },
    room: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Room',
      required: true,
      index: true,
    },
    /** Primary leaseholder (pays rent, has portal login) */
    primaryTenant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    assignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TenantAssignment',
      required: true,
      index: true,
    },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    relation: {
      type: String,
      enum: RELATIONS,
      default: 'other',
    },
    notes: { type: String, trim: true },
    moveInDate: { type: Date, default: Date.now },
    moveOutDate: { type: Date, default: null },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

householdMemberSchema.index({ room: 1, isActive: 1 });
householdMemberSchema.index({ primaryTenant: 1, isActive: 1 });

module.exports = mongoose.model('HouseholdMember', householdMemberSchema);
module.exports.RELATIONS = RELATIONS;

const express = require('express');
const {
  Room,
  TenantAssignment,
  HouseholdMember,
} = require('../models');
const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../utils/AppError');
const {
  authenticate,
  requireStaff,
  requireAdmin,
  assertPropertyAccess,
} = require('../middleware/auth');
const { writeAudit } = require('../services/auditService');
const { RELATIONS } = require('../models/HouseholdMember');

const router = express.Router();
router.use(authenticate, requireStaff);

/** List active household members for a flat */
router.get(
  '/rooms/:roomId',
  asyncHandler(async (req, res) => {
    const room = await Room.findOne({
      _id: req.params.roomId,
      organization: req.auth.organizationId,
    });
    if (!room) throw new AppError('Flat not found', 404);
    assertPropertyAccess(req, room.property);

    const members = await HouseholdMember.find({
      room: room._id,
      organization: req.auth.organizationId,
      isActive: true,
    })
      .sort({ createdAt: 1 })
      .lean();

    const assignment = await TenantAssignment.findOne({
      room: room._id,
      isActive: true,
    })
      .populate('tenant', 'fullName email phone status')
      .lean();

    res.json({
      success: true,
      data: {
        primaryTenant: assignment?.tenant || null,
        assignmentId: assignment?._id || null,
        members,
      },
    });
  })
);

/** Add a co-resident to an occupied flat */
router.post(
  '/rooms/:roomId',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { fullName, phone, email, relation, notes, moveInDate } = req.body;
    if (!fullName || !String(fullName).trim()) {
      throw new AppError('Name is required', 400);
    }

    const room = await Room.findOne({
      _id: req.params.roomId,
      organization: req.auth.organizationId,
    });
    if (!room) throw new AppError('Flat not found', 404);
    assertPropertyAccess(req, room.property);

    const assignment = await TenantAssignment.findOne({
      room: room._id,
      organization: req.auth.organizationId,
      isActive: true,
    });
    if (!assignment) {
      throw new AppError('Assign a primary tenant to this flat before adding residents', 400);
    }

    const rel = String(relation || 'other').toLowerCase();
    if (!RELATIONS.includes(rel)) {
      throw new AppError('Invalid relation', 400);
    }

    const member = await HouseholdMember.create({
      organization: req.auth.organizationId,
      property: room.property,
      floor: room.floor,
      room: room._id,
      primaryTenant: assignment.tenant,
      assignment: assignment._id,
      fullName: String(fullName).trim(),
      phone: phone ? String(phone).trim() : '',
      email: email ? String(email).trim().toLowerCase() : '',
      relation: rel,
      notes: notes ? String(notes).trim() : '',
      moveInDate: moveInDate ? new Date(moveInDate) : new Date(),
      createdBy: req.user._id,
    });

    await writeAudit({
      organization: req.auth.organizationId,
      actor: req.user._id,
      action: 'household.add',
      entityType: 'HouseholdMember',
      entityId: member._id,
      after: member.toObject(),
      req,
    });

    res.status(201).json({ success: true, data: member });
  })
);

router.patch(
  '/:memberId',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const member = await HouseholdMember.findOne({
      _id: req.params.memberId,
      organization: req.auth.organizationId,
      isActive: true,
    });
    if (!member) throw new AppError('Resident not found', 404);
    assertPropertyAccess(req, member.property);

    const before = member.toObject();
    ['fullName', 'phone', 'email', 'notes'].forEach((f) => {
      if (req.body[f] !== undefined) member[f] = req.body[f];
    });
    if (req.body.relation !== undefined) {
      const rel = String(req.body.relation).toLowerCase();
      if (!RELATIONS.includes(rel)) throw new AppError('Invalid relation', 400);
      member.relation = rel;
    }
    if (req.body.moveInDate !== undefined) {
      member.moveInDate = new Date(req.body.moveInDate);
    }
    await member.save();

    await writeAudit({
      organization: req.auth.organizationId,
      actor: req.user._id,
      action: 'household.update',
      entityType: 'HouseholdMember',
      entityId: member._id,
      before,
      after: member.toObject(),
      req,
    });

    res.json({ success: true, data: member });
  })
);

/** Soft-remove a co-resident (does not affect primary tenant) */
router.delete(
  '/:memberId',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const member = await HouseholdMember.findOne({
      _id: req.params.memberId,
      organization: req.auth.organizationId,
      isActive: true,
    });
    if (!member) throw new AppError('Resident not found', 404);
    assertPropertyAccess(req, member.property);

    member.isActive = false;
    member.moveOutDate = new Date();
    await member.save();

    await writeAudit({
      organization: req.auth.organizationId,
      actor: req.user._id,
      action: 'household.remove',
      entityType: 'HouseholdMember',
      entityId: member._id,
      before: member.toObject(),
      req,
    });

    res.json({ success: true, message: 'Resident removed from flat' });
  })
);

module.exports = router;

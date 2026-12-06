import { User } from '../models/User.js';
import { Survey } from '../models/Survey.js';
import { SurveyResponse } from '../models/SurveyResponse.js';
import { Vote } from '../models/Vote.js';
import { Bookmark } from '../models/Bookmark.js';
import { ACCOUNT_STATUS } from '../constants/roles.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { parsePagination } from '../utils/pagination.js';
import { changeUserPassword, logoutAllSessions } from '../services/auth.service.js';
import { uploadMediaBuffer } from '../services/media.service.js';
import { enforceMediaLimits } from '../middleware/uploadMiddleware.js';
import { ConflictError } from '../utils/ApiError.js';

export const getProfile = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    message: 'Profile fetched successfully',
    data: { user: req.user }
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const updates = {};
  if (req.body.fullName !== undefined) updates.fullName = req.body.fullName;
  if (req.body.mobileNumber !== undefined) {
    const existing = await User.findOne({
      mobileNumber: req.body.mobileNumber,
      _id: { $ne: req.user._id }
    });
    if (existing) throw new ConflictError('Mobile number already in use');
    updates.mobileNumber = req.body.mobileNumber;
  }
  if (req.body.optionalDemographics !== undefined) {
    updates.optionalDemographics = {
      ...(req.user.optionalDemographics || {}),
      ...req.body.optionalDemographics
    };
  }

  const user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, { new: true });
  return sendSuccess(res, { message: 'Profile updated', data: { user } });
});

export const changePassword = asyncHandler(async (req, res) => {
  await changeUserPassword(req.user._id, req.body, req);
  return sendSuccess(res, { message: 'Password updated and all active sessions revoked' });
});

export const uploadProfileImage = asyncHandler(async (req, res) => {
  enforceMediaLimits(req.file);
  const media = await uploadMediaBuffer({
    file: req.file,
    folder: 'profiles',
    resourceType: 'PROFILE',
    resourceId: String(req.user._id),
    visibility: 'PUBLIC',
    uploadedBy: req.user._id
  });
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: { profileImage: media.url || media.objectKey } },
    { new: true }
  );
  return sendSuccess(res, {
    message: 'Profile image uploaded',
    data: { user, media }
  });
});

export const getParticipationHistory = asyncHandler(async (req, res) => {
  const [responses, votes] = await Promise.all([
    SurveyResponse.find({ respondentId: req.user._id })
      .populate('surveyId', 'title slug status')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    Vote.find({ userId: req.user._id })
      .populate('pollId', 'title slug status')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
  ]);

  return sendSuccess(res, {
    message: 'Participation history fetched',
    data: { surveyResponses: responses, pollVotes: votes }
  });
});

export const getUserSurveys = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt', 'publishedAt', 'title']);
  const filter = { createdBy: req.user._id };
  const [items, total] = await Promise.all([
    Survey.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Survey.countDocuments(filter)
  ]);
  return sendPaginated(res, { data: items, page, limit, total });
});

export const getUserVotes = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt']);
  const filter = { userId: req.user._id };
  const [items, total] = await Promise.all([
    Vote.find(filter).populate('pollId', 'title slug status').sort(sort).skip(skip).limit(limit).lean(),
    Vote.countDocuments(filter)
  ]);
  return sendPaginated(res, { data: items, page, limit, total });
});

export const getUserBookmarks = asyncHandler(async (req, res) => {
  const { page, limit, skip, sort } = parsePagination(req.query, ['createdAt']);
  const filter = { userId: req.user._id };
  const [items, total] = await Promise.all([
    Bookmark.find(filter).sort(sort).skip(skip).limit(limit).lean(),
    Bookmark.countDocuments(filter)
  ]);
  return sendPaginated(res, { data: items, page, limit, total });
});

export const getPreferences = asyncHandler(async (req, res) => {
  return sendSuccess(res, { data: { preferences: req.user.preferences } });
});

export const updatePreferences = asyncHandler(async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: { preferences: { ...(req.user.preferences || {}), ...req.body } } },
    { new: true }
  );
  return sendSuccess(res, { message: 'Preferences updated', data: { preferences: user.preferences } });
});

export const deactivateAccount = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, {
    $set: { accountStatus: ACCOUNT_STATUS.INACTIVE }
  });
  await logoutAllSessions(req.user._id);
  return sendSuccess(res, { message: 'Account deactivated' });
});

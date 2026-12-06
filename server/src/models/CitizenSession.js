import mongoose from 'mongoose';

const citizenSessionSchema = new mongoose.Schema(
  {
    sessionCode: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    constituencyKey: { type: String, required: true, lowercase: true, index: true },
    locality: { type: String, default: '' },
    assembly: { type: String, default: '' },
    district: { type: String, default: '' },
    state: { type: String, default: 'Telangana' },
    parties: { type: [mongoose.Schema.Types.Mixed], default: [] },
    userPhone: { type: String, default: '' },
    method: { type: String, default: 'Live Citizen Session' },
    status: { type: String, default: 'Live Active Citizen' },
    loginTime: { type: Date, default: Date.now, index: true }
  },
  { timestamps: true }
);

citizenSessionSchema.index({ createdAt: -1 });

export const CitizenSession = mongoose.model('CitizenSession', citizenSessionSchema);

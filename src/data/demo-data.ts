import type {
  Lead, Appointment, Deal, Call, Message, Conversation,
  Campaign, Automation, CostEntry, BusinessSettings, ActivityEvent,
} from '../types';

// ─── Consistent fictional business: "Sunshine Dental Care" ───

export const BUSINESS_NAME = 'Sunshine Dental Care';

export const settings: BusinessSettings = {
  businessName: BUSINESS_NAME,
  industry: 'Dental Care',
  phone: '+1 (555) 234-5678',
  address: '1240 Oak Avenue, Suite 200, Austin, TX 78701',
  timezone: 'America/Chicago',
  currency: 'USD',
  pin: '123456',
  businessHours: {
    monday: { open: '08:00', close: '17:00', closed: false },
    tuesday: { open: '08:00', close: '17:00', closed: false },
    wednesday: { open: '08:00', close: '17:00', closed: false },
    thursday: { open: '08:00', close: '17:00', closed: false },
    friday: { open: '08:00', close: '15:00', closed: false },
    saturday: { open: '09:00', close: '13:00', closed: false },
    sunday: { open: '00:00', close: '00:00', closed: true },
  },
  appointmentDuration: 30,
  bufferTime: 15,
  notifications: {
    newLeads: true,
    appointments: true,
    deals: true,
    failedAutomations: true,
    dailySummary: true,
  },
};

// ─── Leads ───
export const leads: Lead[] = [
  {
    id: 'lead-001', name: 'Sarah Johnson', email: 'sarah.j@email.com', phone: '+1 (555) 111-2001',
    source: 'meta_ads', status: 'qualified', temperature: 'hot', pipelineStage: 'meeting_booked',
    stageHistory: ['leads', 'contacted', 'responded', 'meeting_booked'],
    dateReceived: '2026-11-01T09:15:00', lastActivity: '2026-11-08T14:30:00',
    nextAction: 'Consultation appointment on Nov 12',
    aiSummary: 'Interested in teeth whitening package. Responded quickly to ad. High engagement.',
    aiQualification: 'Strong intent — clicked ad, filled form, answered AI call within 2 hours.',
    customerIntent: 'Cosmetic dentistry — teeth whitening', urgency: 'high',
    notes: ['Prefers afternoon appointments', 'Has dental insurance with Blue Cross'],
    firstTouchSource: 'meta_ads', lastTouchSource: 'direct_call',
  },
  {
    id: 'lead-002', name: 'Michael Chen', email: 'mchen88@gmail.com', phone: '+1 (555) 111-2002',
    source: 'google_ads', status: 'contacted', temperature: 'warm', pipelineStage: 'contacted',
    stageHistory: ['leads', 'contacted'],
    dateReceived: '2026-11-03T11:22:00', lastActivity: '2026-11-07T10:15:00',
    nextAction: 'Follow-up call scheduled for Nov 10',
    aiSummary: 'Looking for family dentist. Has two children. Moved to area recently.',
    aiQualification: 'Moderate intent — searched for dentists, clicked ad, submitted form.',
    customerIntent: 'Family dental care — checkups', urgency: 'medium',
    notes: ['New to the area', 'Looking for Saturday appointments'],
    firstTouchSource: 'google_ads', lastTouchSource: 'whatsapp',
  },
  {
    id: 'lead-003', name: 'Emma Rodriguez', email: 'emma.r@outlook.com', phone: '+1 (555) 111-2003',
    source: 'website', status: 'new', temperature: 'warm', pipelineStage: 'leads',
    stageHistory: ['leads'],
    dateReceived: '2026-11-08T16:45:00', lastActivity: '2026-11-08T16:45:00',
    aiSummary: 'Submitted contact form requesting info about dental implants.',
    aiQualification: 'New lead — no conversation yet. Form indicates interest in implants.',
    customerIntent: 'Dental implants consultation', urgency: 'medium',
    notes: [],
    firstTouchSource: 'website', lastTouchSource: 'website',
  },
  {
    id: 'lead-004', name: 'James Williams', email: 'jwilliams@email.com', phone: '+1 (555) 111-2004',
    source: 'direct_call', status: 'responded', temperature: 'hot', pipelineStage: 'responded',
    stageHistory: ['leads', 'contacted', 'responded'],
    dateReceived: '2026-11-02T08:30:00', lastActivity: '2026-11-06T11:00:00',
    nextAction: 'Send treatment plan options',
    aiSummary: 'Called about toothache. AI receptionist scheduled initial consultation. Very interested in same-week appointment.',
    aiQualification: 'High intent — called directly with urgent need.',
    customerIntent: 'Emergency dental care', urgency: 'high',
    notes: ['Urgent — experiencing pain', 'No current dentist'],
    firstTouchSource: 'direct_call', lastTouchSource: 'direct_call',
  },
  {
    id: 'lead-005', name: 'Lisa Thompson', email: 'lisa.t@yahoo.com', phone: '+1 (555) 111-2005',
    source: 'whatsapp', status: 'qualified', temperature: 'warm', pipelineStage: 'follow_up',
    stageHistory: ['leads', 'contacted', 'responded', 'follow_up'],
    dateReceived: '2026-10-28T13:10:00', lastActivity: '2026-11-05T09:20:00',
    nextAction: 'Waiting for insurance verification',
    aiSummary: 'Inquired via WhatsApp about Invisalign pricing. Has had initial AI call. Interested but checking insurance coverage.',
    aiQualification: 'Qualified — engaged in multiple conversations. Price-sensitive but interested.',
    customerIntent: 'Orthodontics — Invisalign', urgency: 'low',
    notes: ['Checking with insurance provider', 'Interested in payment plans'],
    firstTouchSource: 'whatsapp', lastTouchSource: 'whatsapp',
  },
  {
    id: 'lead-006', name: 'Robert Davis', email: 'rdavis@email.com', phone: '+1 (555) 111-2006',
    source: 'meta_ads', status: 'converted', temperature: 'hot', pipelineStage: 'deal_won',
    stageHistory: ['leads', 'contacted', 'responded', 'meeting_booked', 'deal_won'],
    dateReceived: '2026-10-15T10:00:00', lastActivity: '2026-11-04T15:30:00',
    aiSummary: 'Completed teeth whitening treatment. Very satisfied. Left a 5-star review.',
    aiQualification: 'Converted customer — completed treatment cycle.',
    customerIntent: 'Teeth whitening', urgency: 'low',
    notes: ['Referred two friends', 'Interested in annual cleaning plan'],
    firstTouchSource: 'meta_ads', lastTouchSource: 'direct_call',
  },
  {
    id: 'lead-007', name: 'Patricia Martinez', email: 'pmartinez@gmail.com', phone: '+1 (555) 111-2007',
    source: 'referral', status: 'new', temperature: 'cold', pipelineStage: 'leads',
    stageHistory: ['leads'],
    dateReceived: '2026-11-09T08:00:00', lastActivity: '2026-11-09T08:00:00',
    aiSummary: 'Referred by Robert Davis. No contact yet.',
    customerIntent: 'General dental checkup',
    notes: ['Referral from lead-006 (Robert Davis)'],
    firstTouchSource: 'referral', lastTouchSource: 'referral',
  },
  {
    id: 'lead-008', name: 'David Kim', email: 'dkim@email.com', phone: '+1 (555) 111-2008',
    source: 'google_ads', status: 'lost', temperature: 'cold', pipelineStage: 'leads',
    stageHistory: ['leads'],
    dateReceived: '2026-10-20T14:30:00', lastActivity: '2026-10-25T11:00:00',
    aiSummary: 'Clicked Google ad for dental cleaning. AI called but lead chose another provider.',
    aiQualification: 'Lost — chose competitor based on location proximity.',
    customerIntent: 'Dental cleaning', urgency: 'low',
    notes: ['Preferred a dentist closer to their home'],
    firstTouchSource: 'google_ads', lastTouchSource: 'direct_call',
  },
  {
    id: 'lead-009', name: 'Jennifer Lee', email: 'jlee@email.com', phone: '+1 (555) 111-2009',
    source: 'manual', status: 'contacted', temperature: 'warm', pipelineStage: 'contacted',
    stageHistory: ['leads', 'contacted'],
    dateReceived: '2026-11-05T10:00:00', lastActivity: '2026-11-07T16:45:00',
    nextAction: 'Call back on Nov 11',
    aiSummary: 'Walk-in inquiry, manually added. Interested in dental veneers.',
    customerIntent: 'Cosmetic — dental veneers', urgency: 'medium',
    notes: ['Visited office for info', 'Budget around $3,000-5,000'],
    firstTouchSource: 'manual', lastTouchSource: 'manual',
  },
  {
    id: 'lead-010', name: 'Thomas Brown', email: 'tbrown@email.com', phone: '+1 (555) 111-2010',
    source: 'meta_ads', status: 'qualified', temperature: 'hot', pipelineStage: 'meeting_booked',
    stageHistory: ['leads', 'contacted', 'meeting_booked'],
    dateReceived: '2026-10-25T09:00:00', lastActivity: '2026-11-08T13:00:00',
    nextAction: 'Appointment on Nov 11',
    aiSummary: 'Looking for comprehensive dental work — cleaning, fillings, possible crown. Ready to start treatment.',
    aiQualification: 'High intent — multiple AI conversations, eager to proceed.',
    customerIntent: 'Comprehensive dental care', urgency: 'high',
    notes: ['Has dental anxiety — prefers sedation options', 'Good insurance coverage'],
    firstTouchSource: 'meta_ads', lastTouchSource: 'whatsapp',
  },
  {
    id: 'lead-011', name: 'Amanda Wilson', email: 'awilson@email.com', phone: '+1 (555) 111-2011',
    source: 'website', status: 'responded', temperature: 'warm', pipelineStage: 'responded',
    stageHistory: ['leads', 'contacted', 'responded'],
    dateReceived: '2026-11-06T12:00:00', lastActivity: '2026-11-08T10:30:00',
    nextAction: 'Send pricing info for dental cleaning',
    aiSummary: 'Filled website form for cleaning appointment. AI called and she answered. Interested but wants pricing first.',
    customerIntent: 'Dental cleaning', urgency: 'medium',
    notes: ['Price-conscious', 'No insurance'],
    firstTouchSource: 'website', lastTouchSource: 'direct_call',
  },
  {
    id: 'lead-012', name: 'Christopher Taylor', email: 'ctaylor@email.com', phone: '+1 (555) 111-2012',
    source: 'direct_call', status: 'qualified', temperature: 'hot', pipelineStage: 'meeting_booked',
    stageHistory: ['leads', 'meeting_booked'],
    dateReceived: '2026-10-30T15:20:00', lastActivity: '2026-11-07T09:00:00',
    nextAction: 'Consultation on Nov 13',
    aiSummary: 'Called about broken tooth. Needs crown. Appointment booked with Dr. Martinez.',
    aiQualification: 'High urgency — needs immediate dental care.',
    customerIntent: 'Crown / broken tooth repair', urgency: 'high',
    notes: ['Broken front tooth', 'Wants earliest available appointment'],
    firstTouchSource: 'direct_call', lastTouchSource: 'direct_call',
  },
];

// ─── Appointments ───
export const appointments: Appointment[] = [
  {
    id: 'apt-001', leadId: 'lead-001', customerName: 'Sarah Johnson',
    type: 'Whitening Consultation', date: '2026-11-12', time: '14:00', duration: 30,
    assignedTo: 'Dr. Martinez', location: 'Office — Room 3', status: 'upcoming',
    notes: 'First consultation. Discuss whitening options and pricing.',
    reminders: [
      { date: '2026-11-11T14:00:00', method: 'WhatsApp', status: 'Sent' },
      { date: '2026-11-12T08:00:00', method: 'SMS', status: 'Scheduled' },
    ],
  },
  {
    id: 'apt-002', leadId: 'lead-010', customerName: 'Thomas Brown',
    type: 'Comprehensive Exam', date: '2026-11-11', time: '10:00', duration: 60,
    assignedTo: 'Dr. Martinez', location: 'Office — Room 1', status: 'upcoming',
    notes: 'Full dental exam. Patient has dental anxiety — discuss sedation options.',
    reminders: [
      { date: '2026-11-10T10:00:00', method: 'WhatsApp', status: 'Sent' },
    ],
  },
  {
    id: 'apt-003', leadId: 'lead-012', customerName: 'Christopher Taylor',
    type: 'Emergency — Crown Consultation', date: '2026-11-13', time: '09:00', duration: 45,
    assignedTo: 'Dr. Martinez', location: 'Office — Room 2', status: 'upcoming',
    notes: 'Broken front tooth. Assess for crown. May need temporary fix.',
    reminders: [
      { date: '2026-11-12T09:00:00', method: 'SMS', status: 'Scheduled' },
    ],
  },
  {
    id: 'apt-004', leadId: 'lead-006', customerName: 'Robert Davis',
    type: 'Teeth Whitening — Session 2', date: '2026-11-01', time: '11:00', duration: 45,
    assignedTo: 'Dr. Martinez', location: 'Office — Room 3', status: 'completed',
    notes: 'Second whitening session completed. Patient very happy with results.',
    outcome: 'Treatment completed successfully. Patient will return for annual cleaning.',
    dealId: 'deal-001',
    reminders: [
      { date: '2026-10-31T11:00:00', method: 'WhatsApp', status: 'Sent' },
    ],
  },
  {
    id: 'apt-005', leadId: 'lead-004', customerName: 'James Williams',
    type: 'Initial Consultation', date: '2026-11-04', time: '15:00', duration: 30,
    assignedTo: 'Dr. Martinez', location: 'Office — Room 1', status: 'completed',
    notes: 'Examined toothache. Needs root canal on molar #19.',
    outcome: 'Diagnosed root canal needed. Patient reviewing treatment plan.',
    dealId: 'deal-003',
    reminders: [
      { date: '2026-11-03T15:00:00', method: 'SMS', status: 'Sent' },
    ],
  },
  {
    id: 'apt-006', leadId: 'lead-008', customerName: 'David Kim',
    type: 'Dental Cleaning', date: '2026-10-28', time: '09:00', duration: 30,
    location: 'Office — Room 2', status: 'cancelled',
    notes: 'Cancelled — chose different provider.',
    reminders: [],
  },
  {
    id: 'apt-007', leadId: 'lead-002', customerName: 'Michael Chen',
    type: 'Family Consultation', date: '2026-11-15', time: '10:00', duration: 45,
    assignedTo: 'Dr. Martinez', location: 'Office — Room 1', status: 'upcoming',
    notes: 'Family dental consultation. Two children (ages 8 and 11).',
    reminders: [],
  },
];

// ─── Deals ───
export const deals: Deal[] = [
  {
    id: 'deal-001', leadId: 'lead-006', appointmentId: 'apt-004', customerName: 'Robert Davis',
    contractValue: 1200, cashCollected: 1200, status: 'won',
    aiSummary: 'Teeth whitening package — 2 sessions completed. Full payment collected.',
    createdDate: '2026-10-18', closedDate: '2026-11-01',
  },
  {
    id: 'deal-002', leadId: 'lead-001', customerName: 'Sarah Johnson',
    contractValue: 0, cashCollected: 0, status: 'pending',
    aiSummary: 'Whitening consultation upcoming. Potential for premium whitening package.',
    potentialValue: 1500, createdDate: '2026-11-08', followUpDate: '2026-11-12',
  },
  {
    id: 'deal-003', leadId: 'lead-004', appointmentId: 'apt-005', customerName: 'James Williams',
    contractValue: 2800, cashCollected: 0, status: 'pending',
    aiSummary: 'Root canal treatment plan presented. Patient reviewing options. Insurance pre-authorization in progress.',
    potentialValue: 2800, createdDate: '2026-11-04', followUpDate: '2026-11-10',
  },
  {
    id: 'deal-004', leadId: 'lead-008', customerName: 'David Kim',
    contractValue: 0, cashCollected: 0, status: 'lost',
    lossReason: 'Chose a competitor closer to their home.',
    aiSummary: 'Lead chose another dental provider based on location.',
    createdDate: '2026-10-22', closedDate: '2026-10-25',
  },
  {
    id: 'deal-005', leadId: 'lead-010', customerName: 'Thomas Brown',
    contractValue: 0, cashCollected: 0, status: 'pending',
    aiSummary: 'Comprehensive dental work needed. Appointment scheduled for full exam.',
    potentialValue: 4500, createdDate: '2026-11-08', followUpDate: '2026-11-11',
  },
];

// ─── Calls ───
export const calls: Call[] = [
  {
    id: 'call-001', leadId: 'lead-001', customerName: 'Sarah Johnson', direction: 'outbound',
    aiAgent: 'Lead Follow-up Agent', phoneNumber: '+1 (555) 111-2001',
    date: '2026-11-01T10:30:00', duration: 185, cost: 0.42, outcome: 'answered',
    transcript: 'AI: Hi Sarah, this is the Sunshine Dental Care assistant calling about your inquiry. We noticed you were interested in our teeth whitening services.\nSarah: Yes, I saw the ad on Facebook. How much does it cost?\nAI: Our professional whitening packages start at $800 for a single session, or $1,200 for our recommended two-session package. Would you like to schedule a free consultation?\nSarah: That sounds reasonable. Yes, I would like to come in for a consultation.\nAI: I have availability next Tuesday at 2 PM or Thursday at 10 AM. Which works better for you?\nSarah: Tuesday at 2 PM works.\nAI: I have you booked for Tuesday, November 12th at 2:00 PM with Dr. Martinez. You will receive a confirmation via WhatsApp.',
    aiSummary: 'Sarah is interested in teeth whitening. Booked consultation for Nov 12 at 2 PM. Price-aware but not resistant. High conversion likelihood.',
    customerIntent: 'Teeth whitening package', questionsAndObjections: ['Asked about pricing', 'Wanted to know about results'],
    nextAction: 'Confirm appointment via WhatsApp', linkedAppointmentId: 'apt-001',
    recordingUrl: '#demo-recording',
  },
  {
    id: 'call-002', leadId: 'lead-004', customerName: 'James Williams', direction: 'inbound',
    aiAgent: 'AI Receptionist', phoneNumber: '+1 (555) 111-2004',
    date: '2026-11-02T08:32:00', duration: 142, cost: 0.35, outcome: 'answered',
    aiSummary: 'Patient called about tooth pain. Urgent need. AI receptionist gathered info and scheduled consultation.',
    customerIntent: 'Emergency dental care — toothache',
    questionsAndObjections: ['How soon can I be seen?', 'Do you accept walk-ins?'],
    nextAction: 'Initial consultation booked', linkedAppointmentId: 'apt-005',
    recordingUrl: '#demo-recording',
  },
  {
    id: 'call-003', leadId: 'lead-002', customerName: 'Michael Chen', direction: 'outbound',
    aiAgent: 'Lead Follow-up Agent', phoneNumber: '+1 (555) 111-2002',
    date: '2026-11-03T14:15:00', duration: 0, cost: 0.05, outcome: 'no_answer',
    aiSummary: 'Call not answered. Will retry.',
    nextAction: 'Retry call or send WhatsApp follow-up',
  },
  {
    id: 'call-004', leadId: 'lead-002', customerName: 'Michael Chen', direction: 'outbound',
    aiAgent: 'Lead Follow-up Agent', phoneNumber: '+1 (555) 111-2002',
    date: '2026-11-04T10:00:00', duration: 210, cost: 0.48, outcome: 'answered',
    aiSummary: 'Reached Michael on second attempt. Looking for family dentist for himself and 2 kids. Interested in Saturday availability.',
    customerIntent: 'Family dental care',
    questionsAndObjections: ['Saturday availability?', 'Do you see children?', 'Insurance accepted?'],
    nextAction: 'WhatsApp follow-up with Saturday schedule',
    recordingUrl: '#demo-recording',
  },
  {
    id: 'call-005', leadId: 'lead-010', customerName: 'Thomas Brown', direction: 'outbound',
    aiAgent: 'Lead Follow-up Agent', phoneNumber: '+1 (555) 111-2010',
    date: '2026-10-26T11:00:00', duration: 320, cost: 0.72, outcome: 'answered',
    aiSummary: 'Extended conversation. Patient needs comprehensive work. Has dental anxiety — asked about sedation. Booked full exam.',
    customerIntent: 'Comprehensive dental care with sedation',
    questionsAndObjections: ['Sedation options?', 'How many visits?', 'Total estimated cost?'],
    nextAction: 'Appointment booked for Nov 11', linkedAppointmentId: 'apt-002',
    recordingUrl: '#demo-recording',
  },
  {
    id: 'call-006', leadId: 'lead-005', customerName: 'Lisa Thompson', direction: 'outbound',
    aiAgent: 'Lead Follow-up Agent', phoneNumber: '+1 (555) 111-2005',
    date: '2026-10-29T09:30:00', duration: 195, cost: 0.44, outcome: 'answered',
    aiSummary: 'Discussed Invisalign pricing and treatment timeline. Patient checking insurance coverage before committing.',
    customerIntent: 'Invisalign treatment',
    questionsAndObjections: ['Insurance coverage?', 'Payment plans?', 'Treatment duration?'],
    nextAction: 'Wait for insurance verification, then follow up',
    recordingUrl: '#demo-recording',
  },
  {
    id: 'call-007', leadId: 'lead-008', customerName: 'David Kim', direction: 'outbound',
    aiAgent: 'Lead Follow-up Agent', phoneNumber: '+1 (555) 111-2008',
    date: '2026-10-21T10:00:00', duration: 95, cost: 0.22, outcome: 'answered',
    aiSummary: 'Short call. Patient already has a dentist in mind closer to home. Politely declined.',
    customerIntent: 'Dental cleaning', nextAction: 'No further action — lead lost',
  },
  {
    id: 'call-008', leadId: 'lead-011', customerName: 'Amanda Wilson', direction: 'outbound',
    aiAgent: 'Lead Follow-up Agent', phoneNumber: '+1 (555) 111-2011',
    date: '2026-11-07T14:00:00', duration: 160, cost: 0.38, outcome: 'answered',
    aiSummary: 'Interested in dental cleaning but wants pricing first. No insurance. Send pricing info.',
    customerIntent: 'Affordable dental cleaning',
    questionsAndObjections: ['Price without insurance?', 'Any discounts?'],
    nextAction: 'Send pricing information',
    recordingUrl: '#demo-recording',
  },
  {
    id: 'call-009', leadId: 'lead-012', customerName: 'Christopher Taylor', direction: 'inbound',
    aiAgent: 'AI Receptionist', phoneNumber: '+1 (555) 111-2012',
    date: '2026-10-30T15:22:00', duration: 130, cost: 0.32, outcome: 'answered',
    aiSummary: 'Emergency call — broken front tooth. AI receptionist booked earliest available appointment.',
    customerIntent: 'Emergency crown consultation',
    nextAction: 'Appointment on Nov 13', linkedAppointmentId: 'apt-003',
    recordingUrl: '#demo-recording',
  },
  {
    id: 'call-010', leadId: 'lead-003', customerName: 'Emma Rodriguez', direction: 'outbound',
    aiAgent: 'Lead Follow-up Agent', phoneNumber: '+1 (555) 111-2003',
    date: '2026-11-09T10:00:00', duration: 0, cost: 0.05, outcome: 'voicemail',
    aiSummary: 'Left voicemail introducing Sunshine Dental Care and mentioning her implant inquiry.',
    nextAction: 'Send WhatsApp follow-up',
  },
];

// ─── Messages / Conversations ───
export const conversations: Conversation[] = [
  {
    id: 'conv-001', leadId: 'lead-001', customerName: 'Sarah Johnson', channel: 'whatsapp',
    lastMessageDate: '2026-11-08T14:30:00',
    messages: [
      { id: 'msg-001', leadId: 'lead-001', customerName: 'Sarah Johnson', channel: 'whatsapp', direction: 'outbound', content: 'Hi Sarah! 👋 This is Sunshine Dental Care. Your whitening consultation is confirmed for Tuesday, Nov 12 at 2:00 PM with Dr. Martinez. Reply YES to confirm or RESCHEDULE to change.', date: '2026-11-08T09:00:00', status: 'read' },
      { id: 'msg-002', leadId: 'lead-001', customerName: 'Sarah Johnson', channel: 'whatsapp', direction: 'inbound', content: 'YES, confirmed! Looking forward to it. Is there anything I should prepare?', date: '2026-11-08T10:15:00', status: 'read' },
      { id: 'msg-003', leadId: 'lead-001', customerName: 'Sarah Johnson', channel: 'whatsapp', direction: 'outbound', content: 'Great! No special preparation needed. Just bring your insurance card and arrive 10 minutes early to fill out a short form. See you Tuesday! 😊', date: '2026-11-08T14:30:00', status: 'delivered' },
    ],
  },
  {
    id: 'conv-002', leadId: 'lead-002', customerName: 'Michael Chen', channel: 'whatsapp',
    lastMessageDate: '2026-11-07T10:15:00',
    messages: [
      { id: 'msg-004', leadId: 'lead-002', customerName: 'Michael Chen', channel: 'whatsapp', direction: 'outbound', content: 'Hi Michael! Thanks for your interest in Sunshine Dental Care. We offer family dental packages and have Saturday hours. Would you like to book a family consultation?', date: '2026-11-05T11:00:00', status: 'read' },
      { id: 'msg-005', leadId: 'lead-002', customerName: 'Michael Chen', channel: 'whatsapp', direction: 'inbound', content: 'Hi! Yes, we need a dentist for our family. My kids are 8 and 11. Do you see children that age?', date: '2026-11-05T12:30:00', status: 'read' },
      { id: 'msg-006', leadId: 'lead-002', customerName: 'Michael Chen', channel: 'whatsapp', direction: 'outbound', content: 'Absolutely! Dr. Martinez sees patients of all ages. We have a family-friendly environment with kid-friendly amenities. Saturday Nov 15 at 10 AM works for a family consultation. Shall I book it?', date: '2026-11-06T09:00:00', status: 'read' },
      { id: 'msg-007', leadId: 'lead-002', customerName: 'Michael Chen', channel: 'whatsapp', direction: 'inbound', content: 'That works! Please book it. What insurance do you accept?', date: '2026-11-07T10:15:00', status: 'read' },
    ],
  },
  {
    id: 'conv-003', leadId: 'lead-005', customerName: 'Lisa Thompson', channel: 'whatsapp',
    lastMessageDate: '2026-11-05T09:20:00',
    messages: [
      { id: 'msg-008', leadId: 'lead-005', customerName: 'Lisa Thompson', channel: 'whatsapp', direction: 'inbound', content: 'Hi, I am interested in Invisalign. How much does it cost and how long does treatment take?', date: '2026-10-28T13:10:00', status: 'read' },
      { id: 'msg-009', leadId: 'lead-005', customerName: 'Lisa Thompson', channel: 'whatsapp', direction: 'outbound', content: 'Hi Lisa! Invisalign treatment at Sunshine Dental typically ranges from $3,500-$6,000 depending on complexity. Treatment usually takes 6-18 months. We offer free consultations and payment plans! Would you like to schedule one?', date: '2026-10-28T14:00:00', status: 'read' },
      { id: 'msg-010', leadId: 'lead-005', customerName: 'Lisa Thompson', channel: 'whatsapp', direction: 'inbound', content: 'That is helpful, thank you. I need to check with my insurance first. I will get back to you.', date: '2026-11-05T09:20:00', status: 'read' },
    ],
  },
  {
    id: 'conv-004', leadId: 'lead-010', customerName: 'Thomas Brown', channel: 'sms',
    lastMessageDate: '2026-11-08T13:00:00',
    messages: [
      { id: 'msg-011', leadId: 'lead-010', customerName: 'Thomas Brown', channel: 'sms', direction: 'outbound', content: 'Sunshine Dental: Your comprehensive dental exam is confirmed for Nov 11 at 10:00 AM. We offer sedation options for patient comfort. Reply CONFIRM or call (555) 234-5678.', date: '2026-11-08T13:00:00', status: 'delivered' },
    ],
  },
];

// ─── Campaigns ───
export const campaigns: Campaign[] = [
  {
    id: 'camp-001', name: 'Previous Patient Reactivation', status: 'active',
    startDate: '2026-10-15', description: 'Reaching out to patients who have not visited in over 12 months to offer a special cleaning and checkup package.',
    totalCustomers: 45, contactedCustomers: 38, respondedCustomers: 14, successfulOutcomes: 8,
    fields: [
      { key: 'lastVisit', label: 'Last Visit', type: 'date' },
      { key: 'treatmentHistory', label: 'Treatment History', type: 'text' },
      { key: 'reactivationOffer', label: 'Offer Sent', type: 'text' },
      { key: 'responseDate', label: 'Response Date', type: 'date' },
    ],
    customers: [
      { id: 'cc-001', name: 'Angela Foster', phone: '+1 (555) 300-0001', email: 'afoster@email.com', status: 'Appointment Booked', lastContact: '2026-11-05', outcome: 'Booked cleaning', lastVisit: '2025-06-15', treatmentHistory: 'Cleaning, filling', reactivationOffer: '$99 Cleaning Special', responseDate: '2026-11-03' },
      { id: 'cc-002', name: 'Mark Stevens', phone: '+1 (555) 300-0002', status: 'Contacted — No Response', lastContact: '2026-10-28', lastVisit: '2025-03-20', treatmentHistory: 'Cleaning', reactivationOffer: '$99 Cleaning Special' },
      { id: 'cc-003', name: 'Diana Powell', phone: '+1 (555) 300-0003', email: 'dpowell@email.com', status: 'Declined', lastContact: '2026-10-22', outcome: 'Has new dentist', lastVisit: '2024-11-10', treatmentHistory: 'Cleaning, whitening', reactivationOffer: '$99 Cleaning Special', responseDate: '2026-10-22' },
      { id: 'cc-004', name: 'Kevin Wright', phone: '+1 (555) 300-0004', status: 'Voicemail Left', lastContact: '2026-11-01', lastVisit: '2025-01-08', treatmentHistory: 'Crown, cleaning', reactivationOffer: '$99 Cleaning Special' },
      { id: 'cc-005', name: 'Rachel Green', phone: '+1 (555) 300-0005', email: 'rgreen@email.com', status: 'Appointment Booked', lastContact: '2026-11-06', outcome: 'Booked cleaning + whitening', lastVisit: '2025-08-22', treatmentHistory: 'Cleaning', reactivationOffer: '$99 Cleaning Special', responseDate: '2026-11-06' },
    ],
    metrics: [
      { label: 'Contact Rate', value: '84%' },
      { label: 'Response Rate', value: '31%' },
      { label: 'Reactivation Rate', value: '18%' },
      { label: 'Avg. Days to Respond', value: '3.2' },
      { label: 'Revenue Recovered', value: '$2,400' },
    ],
  },
  {
    id: 'camp-002', name: 'Holiday Whitening Promo', status: 'active',
    startDate: '2026-11-01', description: 'Holiday season promotion for teeth whitening at discounted rates.',
    totalCustomers: 120, contactedCustomers: 85, respondedCustomers: 22, successfulOutcomes: 11,
    fields: [
      { key: 'adSource', label: 'Ad Source', type: 'text' },
      { key: 'promoCode', label: 'Promo Code', type: 'text' },
      { key: 'discountApplied', label: 'Discount', type: 'text' },
    ],
    customers: [
      { id: 'cc-010', name: 'Sarah Johnson', phone: '+1 (555) 111-2001', email: 'sarah.j@email.com', status: 'Consultation Scheduled', lastContact: '2026-11-08', outcome: 'Booked consultation', adSource: 'Meta Ads', promoCode: 'HOLIDAY25', discountApplied: '25% off' },
      { id: 'cc-011', name: 'Nina Patel', phone: '+1 (555) 300-0010', status: 'Interested — Follow-up', lastContact: '2026-11-07', adSource: 'Google Ads', promoCode: 'HOLIDAY25' },
      { id: 'cc-012', name: 'Carlos Mendez', phone: '+1 (555) 300-0011', email: 'cmendez@email.com', status: 'Contacted', lastContact: '2026-11-06', adSource: 'Meta Ads', promoCode: 'HOLIDAY25' },
    ],
    metrics: [
      { label: 'Contact Rate', value: '71%' },
      { label: 'Response Rate', value: '18%' },
      { label: 'Conversion Rate', value: '9%' },
      { label: 'Promo Codes Used', value: '11' },
      { label: 'Revenue Generated', value: '$9,900' },
    ],
  },
];

// ─── Automations ───
export const automations: Automation[] = [
  {
    id: 'auto-001', name: 'AI Lead Follow-up', description: 'Automatically calls new leads within 5 minutes of form submission.',
    status: 'active', totalExecutions: 156, successfulExecutions: 142, failedExecutions: 14, lastRun: '2026-11-09T10:05:00',
    recentExecutions: [
      { id: 'ae-001', date: '2026-11-09T10:05:00', status: 'success', relatedCustomer: 'Emma Rodriguez', message: 'AI call placed — left voicemail.' },
      { id: 'ae-002', date: '2026-11-08T16:48:00', status: 'success', relatedCustomer: 'Amanda Wilson', message: 'AI call answered — pricing info discussed.' },
      { id: 'ae-003', date: '2026-11-08T09:12:00', status: 'failed', message: 'Call could not be placed — phone number format invalid.' },
    ],
  },
  {
    id: 'auto-002', name: 'AI Receptionist', description: 'Answers inbound calls and routes or handles patient inquiries.',
    status: 'active', totalExecutions: 312, successfulExecutions: 298, failedExecutions: 14, lastRun: '2026-11-09T08:45:00',
    recentExecutions: [
      { id: 'ae-004', date: '2026-11-09T08:45:00', status: 'success', relatedCustomer: 'Walk-in Caller', message: 'Call answered and routed to voicemail (outside hours).' },
      { id: 'ae-005', date: '2026-11-08T11:20:00', status: 'success', relatedCustomer: 'Christopher Taylor', message: 'Appointment booked for broken tooth.' },
    ],
  },
  {
    id: 'auto-003', name: 'Missed-call Recovery', description: 'Sends WhatsApp message when an inbound call is missed.',
    status: 'active', totalExecutions: 48, successfulExecutions: 45, failedExecutions: 3, lastRun: '2026-11-08T17:30:00',
    recentExecutions: [
      { id: 'ae-006', date: '2026-11-08T17:30:00', status: 'success', message: 'WhatsApp sent to missed caller — number ending in 4521.' },
      { id: 'ae-007', date: '2026-11-07T12:00:00', status: 'failed', message: 'WhatsApp delivery failed — number not on WhatsApp.' },
    ],
  },
  {
    id: 'auto-004', name: 'Appointment Reminders', description: 'Sends WhatsApp and SMS reminders 24 hours and 2 hours before appointments.',
    status: 'active', totalExecutions: 89, successfulExecutions: 86, failedExecutions: 3, lastRun: '2026-11-08T14:00:00',
    recentExecutions: [
      { id: 'ae-008', date: '2026-11-08T14:00:00', status: 'success', relatedCustomer: 'Sarah Johnson', message: 'WhatsApp reminder sent for Nov 12 appointment.' },
      { id: 'ae-009', date: '2026-11-08T08:00:00', status: 'success', relatedCustomer: 'Thomas Brown', message: 'SMS reminder sent for Nov 11 appointment.' },
      { id: 'ae-010', date: '2026-11-07T14:00:00', status: 'failed', relatedCustomer: 'Unknown', message: 'Appointment reminder could not be delivered — customer phone unreachable.' },
    ],
  },
  {
    id: 'auto-005', name: 'WhatsApp Follow-up', description: 'Sends follow-up messages to leads who have not responded within 48 hours.',
    status: 'active', totalExecutions: 67, successfulExecutions: 62, failedExecutions: 5, lastRun: '2026-11-08T10:00:00',
    recentExecutions: [
      { id: 'ae-011', date: '2026-11-08T10:00:00', status: 'success', relatedCustomer: 'Michael Chen', message: 'Follow-up WhatsApp sent about family consultation.' },
    ],
  },
  {
    id: 'auto-006', name: 'Review Requests', description: 'Requests Google reviews from patients after completed appointments.',
    status: 'active', totalExecutions: 34, successfulExecutions: 31, failedExecutions: 3, lastRun: '2026-11-04T16:00:00',
    recentExecutions: [
      { id: 'ae-012', date: '2026-11-04T16:00:00', status: 'success', relatedCustomer: 'Robert Davis', message: 'Review request sent. Patient left 5-star review.' },
    ],
  },
];

// ─── Costs ───
export const costs: CostEntry[] = [
  { id: 'cost-001', category: 'Voice & Telephony', provider: 'Telnyx', amount: 45.80, currency: 'USD', date: '2026-11-01', description: 'November voice minutes and phone numbers' },
  { id: 'cost-002', category: 'AI Voice Agent', provider: 'Vapi', amount: 128.50, currency: 'USD', date: '2026-11-01', description: 'AI agent usage — 312 calls processed' },
  { id: 'cost-003', category: 'LLM APIs', provider: 'OpenAI', amount: 67.20, currency: 'USD', date: '2026-11-01', description: 'GPT-4 API calls for AI processing' },
  { id: 'cost-004', category: 'WhatsApp', provider: 'Meta', amount: 32.40, currency: 'USD', date: '2026-11-01', description: 'WhatsApp Business API messages' },
  { id: 'cost-005', category: 'Automation', provider: 'Make.com', amount: 29.00, currency: 'USD', date: '2026-11-01', description: 'Make.com Pro plan — workflow operations' },
  { id: 'cost-006', category: 'Software', provider: 'Various', amount: 89.00, currency: 'USD', date: '2026-11-01', description: 'CRM hosting, domain, and tools' },
  { id: 'cost-007', category: 'Advertising', provider: 'Meta Ads', amount: 450.00, currency: 'USD', date: '2026-11-01', description: 'Facebook and Instagram ad spend' },
  { id: 'cost-008', category: 'Advertising', provider: 'Google Ads', amount: 320.00, currency: 'USD', date: '2026-11-01', description: 'Google search and display ads' },
  // October
  { id: 'cost-009', category: 'Voice & Telephony', provider: 'Telnyx', amount: 38.60, currency: 'USD', date: '2026-10-01', description: 'October voice minutes' },
  { id: 'cost-010', category: 'AI Voice Agent', provider: 'Vapi', amount: 112.00, currency: 'USD', date: '2026-10-01', description: 'October AI agent usage' },
  { id: 'cost-011', category: 'LLM APIs', provider: 'OpenAI', amount: 54.80, currency: 'USD', date: '2026-10-01', description: 'October GPT-4 API calls' },
  { id: 'cost-012', category: 'WhatsApp', provider: 'Meta', amount: 28.10, currency: 'USD', date: '2026-10-01', description: 'October WhatsApp messages' },
  { id: 'cost-013', category: 'Automation', provider: 'Make.com', amount: 29.00, currency: 'USD', date: '2026-10-01', description: 'October Make.com plan' },
  { id: 'cost-014', category: 'Software', provider: 'Various', amount: 89.00, currency: 'USD', date: '2026-10-01', description: 'October software subscriptions' },
  { id: 'cost-015', category: 'Advertising', provider: 'Meta Ads', amount: 380.00, currency: 'USD', date: '2026-10-01', description: 'October Meta ad spend' },
  { id: 'cost-016', category: 'Advertising', provider: 'Google Ads', amount: 290.00, currency: 'USD', date: '2026-10-01', description: 'October Google ad spend' },
];

// ─── Activity Timeline ───
export const activities: ActivityEvent[] = [
  { id: 'act-001', leadId: 'lead-001', type: 'form_submission', description: 'Sarah Johnson submitted a contact form via Meta ad.', date: '2026-11-01T09:15:00' },
  { id: 'act-002', leadId: 'lead-001', type: 'call', description: 'AI follow-up call answered. Discussed whitening options.', date: '2026-11-01T10:30:00' },
  { id: 'act-003', leadId: 'lead-001', type: 'appointment', description: 'Consultation booked for Nov 12 at 2:00 PM.', date: '2026-11-01T10:35:00' },
  { id: 'act-004', leadId: 'lead-001', type: 'message', description: 'WhatsApp appointment confirmation sent.', date: '2026-11-08T09:00:00' },
  { id: 'act-005', leadId: 'lead-001', type: 'message', description: 'Sarah confirmed appointment via WhatsApp.', date: '2026-11-08T10:15:00' },
  { id: 'act-006', leadId: 'lead-004', type: 'call', description: 'James Williams called about toothache. AI receptionist handled.', date: '2026-11-02T08:32:00' },
  { id: 'act-007', leadId: 'lead-004', type: 'appointment', description: 'Initial consultation booked for Nov 4.', date: '2026-11-02T08:35:00' },
  { id: 'act-008', leadId: 'lead-004', type: 'appointment', description: 'Consultation completed. Root canal recommended.', date: '2026-11-04T15:30:00' },
  { id: 'act-009', leadId: 'lead-004', type: 'deal', description: 'Deal created — root canal treatment plan ($2,800).', date: '2026-11-04T16:00:00' },
  { id: 'act-010', leadId: 'lead-006', type: 'appointment', description: 'Whitening session 2 completed.', date: '2026-11-01T11:45:00' },
  { id: 'act-011', leadId: 'lead-006', type: 'deal', description: 'Deal won — $1,200 whitening package. Full payment collected.', date: '2026-11-01T12:00:00' },
  { id: 'act-012', leadId: 'lead-010', type: 'call', description: 'AI call — discussed comprehensive dental work and sedation options.', date: '2026-10-26T11:00:00' },
  { id: 'act-013', leadId: 'lead-010', type: 'appointment', description: 'Comprehensive exam booked for Nov 11.', date: '2026-10-26T11:05:00' },
  { id: 'act-014', leadId: 'lead-003', type: 'form_submission', description: 'Emma Rodriguez submitted contact form about dental implants.', date: '2026-11-08T16:45:00' },
  { id: 'act-015', leadId: 'lead-003', type: 'call', description: 'AI follow-up call — left voicemail.', date: '2026-11-09T10:00:00' },
];

// ─── Computed analytics helpers ───
export function getMonthlyRevenue() {
  return [
    { month: 'Jun', contractValue: 4200, cashCollected: 3800 },
    { month: 'Jul', contractValue: 5100, cashCollected: 4600 },
    { month: 'Aug', contractValue: 3800, cashCollected: 3500 },
    { month: 'Sep', contractValue: 6200, cashCollected: 5400 },
    { month: 'Oct', contractValue: 7800, cashCollected: 6900 },
    { month: 'Nov', contractValue: 8500, cashCollected: 1200 },
  ];
}

export function getMonthlyCosts() {
  return [
    { month: 'Jun', total: 820, ai: 180, telephony: 35, ads: 520, other: 85 },
    { month: 'Jul', total: 890, ai: 195, telephony: 38, ads: 560, other: 97 },
    { month: 'Aug', total: 780, ai: 170, telephony: 32, ads: 480, other: 98 },
    { month: 'Sep', total: 950, ai: 210, telephony: 42, ads: 600, other: 98 },
    { month: 'Oct', total: 1022, ai: 195, telephony: 39, ads: 670, other: 118 },
    { month: 'Nov', total: 1162, ai: 228, telephony: 46, ads: 770, other: 118 },
  ];
}

export function getLeadsBySource() {
  return [
    { source: 'Meta Ads', count: 42, percentage: 35 },
    { source: 'Google Ads', count: 28, percentage: 23 },
    { source: 'Website', count: 22, percentage: 18 },
    { source: 'Direct Calls', count: 15, percentage: 13 },
    { source: 'WhatsApp', count: 8, percentage: 7 },
    { source: 'Referrals', count: 5, percentage: 4 },
  ];
}

export function getConversionFunnel() {
  return [
    { stage: 'Leads', count: 120 },
    { stage: 'Contacted', count: 95 },
    { stage: 'Responded', count: 58 },
    { stage: 'Meeting Booked', count: 32 },
    { stage: 'Deal Won', count: 18 },
  ];
}

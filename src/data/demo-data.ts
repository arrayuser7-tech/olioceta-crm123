 Find any import of demo-data or any use of the identifier `demo`
PS C:\Users\ACER\.gemini\antigravity\brain\52d2063b-ea20-4ee9-8875-3924d7409bf4\scratch\extracted\olioceta-crm123-main> Get-ChildItem -Recurse -Include *.ts,*.tsx | Select-String -Pattern 'demo\.' -SimpleMatch
PS C:\Users\ACER\.gemini\antigravity\brain\52d2063b-ea20-4ee9-8875-3924d7409bf4\scratch\extracted\olioceta-crm123-main>
PS C:\Users\ACER\.gemini\antigravity\brain\52d2063b-ea20-4ee9-8875-3924d7409bf4\scratch\extracted\olioceta-crm123-main> # 2. Find hard‑coded 2026 dates or year strings
PS C:\Users\ACER\.gemini\antigravity\brain\52d2063b-ea20-4ee9-8875-3924d7409bf4\scratch\extracted\olioceta-crm123-main> Get-ChildItem -Recurse -Include *.ts,*.tsx | Select-String -Pattern '2026' -SimpleMatch

node_modules\oxlint\dist\index.d.ts:675: * - builtin -
Latest ECMAScript globals, equivalent to es2026.
node_modules\oxlint\dist\index.d.ts:689: * - es2026 -
ECMAScript 2026 globals.
node_modules\recharts\types\cartesian\ReferenceDot.d.ts:21:
   * @example <ReferenceDot x="January" y="2026" />
node_modules\recharts\types\cartesian\ReferenceDot.d.ts:30:
   * @example <ReferenceDot x="January" y="2026" />
node_modules\vite\dist\node\index.d.ts:2728:   * are
included in the Baseline Widely Available on 2026-01-01.
olioceta-crm123-upload\server\config.ts:11:  jwtSecret:
process.env.JWT_SECRET ||
'olioceta-crm-super-secret-jwt-key-2026',
olioceta-crm123-upload\server\testServer.ts:208:
date: '2026-11-28',
olioceta-crm123-upload\src\data\demo-data.ts:44:
dateReceived: '2026-11-01T09:15:00', lastActivity:
'2026-11-08T14:30:00',
olioceta-crm123-upload\src\data\demo-data.ts:56:
dateReceived: '2026-11-03T11:22:00', lastActivity:
'2026-11-07T10:15:00',
olioceta-crm123-upload\src\data\demo-data.ts:68:
dateReceived: '2026-11-08T16:45:00', lastActivity:
'2026-11-08T16:45:00',
olioceta-crm123-upload\src\data\demo-data.ts:79:
dateReceived: '2026-11-02T08:30:00', lastActivity:
'2026-11-06T11:00:00',
olioceta-crm123-upload\src\data\demo-data.ts:91:
dateReceived: '2026-10-28T13:10:00', lastActivity:
'2026-11-05T09:20:00',
olioceta-crm123-upload\src\data\demo-data.ts:103:
dateReceived: '2026-10-15T10:00:00', lastActivity:
'2026-11-04T15:30:00',
olioceta-crm123-upload\src\data\demo-data.ts:114:
dateReceived: '2026-11-09T08:00:00', lastActivity:
'2026-11-09T08:00:00',
olioceta-crm123-upload\src\data\demo-data.ts:124:
dateReceived: '2026-10-20T14:30:00', lastActivity:
'2026-10-25T11:00:00',
olioceta-crm123-upload\src\data\demo-data.ts:135:
dateReceived: '2026-11-05T10:00:00', lastActivity:
'2026-11-07T16:45:00',
olioceta-crm123-upload\src\data\demo-data.ts:146:
dateReceived: '2026-10-25T09:00:00', lastActivity:
'2026-11-08T13:00:00',
olioceta-crm123-upload\src\data\demo-data.ts:158:
dateReceived: '2026-11-06T12:00:00', lastActivity:
'2026-11-08T10:30:00',
olioceta-crm123-upload\src\data\demo-data.ts:169:
dateReceived: '2026-10-30T15:20:00', lastActivity:
'2026-11-07T09:00:00',
olioceta-crm123-upload\src\data\demo-data.ts:183:    type:
'Whitening Consultation', date: '2026-11-12', time: '14:00',
duration: 30,
olioceta-crm123-upload\src\data\demo-data.ts:187:      {
date: '2026-11-11T14:00:00', method: 'WhatsApp', status:
'Sent' },
olioceta-crm123-upload\src\data\demo-data.ts:188:      {
date: '2026-11-12T08:00:00', method: 'SMS', status:
'Scheduled' },
olioceta-crm123-upload\src\data\demo-data.ts:193:    type:
'Comprehensive Exam', date: '2026-11-11', time: '10:00',
duration: 60,
olioceta-crm123-upload\src\data\demo-data.ts:197:      {
date: '2026-11-10T10:00:00', method: 'WhatsApp', status:
'Sent' },
olioceta-crm123-upload\src\data\demo-data.ts:202:    type:
'Emergency — Crown Consultation', date: '2026-11-13', time:
'09:00', duration: 45,
olioceta-crm123-upload\src\data\demo-data.ts:206:      {
date: '2026-11-12T09:00:00', method: 'SMS', status:
'Scheduled' },
olioceta-crm123-upload\src\data\demo-data.ts:211:    type:
'Teeth Whitening — Session 2', date: '2026-11-01', time:
'11:00', duration: 45,
olioceta-crm123-upload\src\data\demo-data.ts:217:      {
date: '2026-10-31T11:00:00', method: 'WhatsApp', status:
'Sent' },
olioceta-crm123-upload\src\data\demo-data.ts:222:    type:
'Initial Consultation', date: '2026-11-04', time: '15:00',
duration: 30,
olioceta-crm123-upload\src\data\demo-data.ts:228:      {
date: '2026-11-03T15:00:00', method: 'SMS', status: 'Sent' },
olioceta-crm123-upload\src\data\demo-data.ts:233:    type:
'Dental Cleaning', date: '2026-10-28', time: '09:00',
duration: 30,
olioceta-crm123-upload\src\data\demo-data.ts:240:    type:
'Family Consultation', date: '2026-11-15', time: '10:00',
duration: 45,
olioceta-crm123-upload\src\data\demo-data.ts:253:
createdDate: '2026-10-18', closedDate: '2026-11-01',
olioceta-crm123-upload\src\data\demo-data.ts:259:
potentialValue: 1500, createdDate: '2026-11-08',
followUpDate: '2026-11-12',
olioceta-crm123-upload\src\data\demo-data.ts:265:
potentialValue: 2800, createdDate: '2026-11-04',
followUpDate: '2026-11-10',
olioceta-crm123-upload\src\data\demo-data.ts:272:
createdDate: '2026-10-22', closedDate: '2026-10-25',
olioceta-crm123-upload\src\data\demo-data.ts:278:
potentialValue: 4500, createdDate: '2026-11-08',
followUpDate: '2026-11-11',
olioceta-crm123-upload\src\data\demo-data.ts:287:    date:
'2026-11-01T10:30:00', duration: 185, cost: 0.42, outcome:
'answered',
olioceta-crm123-upload\src\data\demo-data.ts:297:    date:
'2026-11-02T08:32:00', duration: 142, cost: 0.35, outcome:
'answered',
olioceta-crm123-upload\src\data\demo-data.ts:307:    date:
'2026-11-03T14:15:00', duration: 0, cost: 0.05, outcome:
'no_answer',
olioceta-crm123-upload\src\data\demo-data.ts:314:    date:
'2026-11-04T10:00:00', duration: 210, cost: 0.48, outcome:
'answered',
olioceta-crm123-upload\src\data\demo-data.ts:324:    date:
'2026-10-26T11:00:00', duration: 320, cost: 0.72, outcome:
'answered',
olioceta-crm123-upload\src\data\demo-data.ts:334:    date:
'2026-10-29T09:30:00', duration: 195, cost: 0.44, outcome:
'answered',
olioceta-crm123-upload\src\data\demo-data.ts:344:    date:
'2026-10-21T10:00:00', duration: 95, cost: 0.22, outcome:
'answered',
olioceta-crm123-upload\src\data\demo-data.ts:351:    date:
'2026-11-07T14:00:00', duration: 160, cost: 0.38, outcome:
'answered',
olioceta-crm123-upload\src\data\demo-data.ts:361:    date:
'2026-10-30T15:22:00', duration: 130, cost: 0.32, outcome:
'answered',
olioceta-crm123-upload\src\data\demo-data.ts:370:    date:
'2026-11-09T10:00:00', duration: 0, cost: 0.05, outcome:
'voicemail',
olioceta-crm123-upload\src\data\demo-data.ts:380:
lastMessageDate: '2026-11-08T14:30:00',
olioceta-crm123-upload\src\data\demo-data.ts:382:      { id:
'msg-001', leadId: 'lead-001', customerName: 'Sarah
Johnson', channel: 'whatsapp', direction: 'outbound',
content: 'Hi Sarah! 👋 This is Sunshine Dental Care. Your
whitening consultation is confirmed for Tuesday, Nov 12 at
2:00 PM with Dr. Martinez. Reply YES to confirm or
RESCHEDULE to change.', date: '2026-11-08T09:00:00', status:
'read' },
olioceta-crm123-upload\src\data\demo-data.ts:383:      { id:
'msg-002', leadId: 'lead-001', customerName: 'Sarah
Johnson', channel: 'whatsapp', direction: 'inbound',
content: 'YES, confirmed! Looking forward to it. Is there
anything I should prepare?', date: '2026-11-08T10:15:00',
status: 'read' },
olioceta-crm123-upload\src\data\demo-data.ts:384:      { id:
'msg-003', leadId: 'lead-001', customerName: 'Sarah
Johnson', channel: 'whatsapp', direction: 'outbound',
content: 'Great! No special preparation needed. Just bring
your insurance card and arrive 10 minutes early to fill out
a short form. See you Tuesday! 😊', date:
'2026-11-08T14:30:00', status: 'delivered' },
olioceta-crm123-upload\src\data\demo-data.ts:389:
lastMessageDate: '2026-11-07T10:15:00',
olioceta-crm123-upload\src\data\demo-data.ts:391:      { id:
'msg-004', leadId: 'lead-002', customerName: 'Michael Chen',
channel: 'whatsapp', direction: 'outbound', content: 'Hi
Michael! Thanks for your interest in Sunshine Dental Care.
We offer family dental packages and have Saturday hours.
Would you like to book a family consultation?', date:
'2026-11-05T11:00:00', status: 'read' },
olioceta-crm123-upload\src\data\demo-data.ts:392:      { id:
'msg-005', leadId: 'lead-002', customerName: 'Michael Chen',
channel: 'whatsapp', direction: 'inbound', content: 'Hi!
Yes, we need a dentist for our family. My kids are 8 and 11.
Do you see children that age?', date: '2026-11-05T12:30:00',
status: 'read' },
olioceta-crm123-upload\src\data\demo-data.ts:393:      { id:
'msg-006', leadId: 'lead-002', customerName: 'Michael Chen',
channel: 'whatsapp', direction: 'outbound', content:
'Absolutely! Dr. Martinez sees patients of all ages. We have
a family-friendly environment with kid-friendly amenities.
Saturday Nov 15 at 10 AM works for a family consultation.
Shall I book it?', date: '2026-11-06T09:00:00', status:
'read' },
olioceta-crm123-upload\src\data\demo-data.ts:394:      { id:
'msg-007', leadId: 'lead-002', customerName: 'Michael Chen',
channel: 'whatsapp', direction: 'inbound', content: 'That
works! Please book it. What insurance do you accept?', date:
'2026-11-07T10:15:00', status: 'read' },
olioceta-crm123-upload\src\data\demo-data.ts:399:
lastMessageDate: '2026-11-05T09:20:00',
olioceta-crm123-upload\src\data\demo-data.ts:401:      { id:
'msg-008', leadId: 'lead-005', customerName: 'Lisa
Thompson', channel: 'whatsapp', direction: 'inbound',
content: 'Hi, I am interested in Invisalign. How much does
it cost and how long does treatment take?', date:
'2026-10-28T13:10:00', status: 'read' },
olioceta-crm123-upload\src\data\demo-data.ts:402:      { id:
'msg-009', leadId: 'lead-005', customerName: 'Lisa
Thompson', channel: 'whatsapp', direction: 'outbound',
content: 'Hi Lisa! Invisalign treatment at Sunshine Dental
typically ranges from $3,500-$6,000 depending on complexity.
Treatment usually takes 6-18 months. We offer free
consultations and payment plans! Would you like to schedule
one?', date: '2026-10-28T14:00:00', status: 'read' },
olioceta-crm123-upload\src\data\demo-data.ts:403:      { id:
'msg-010', leadId: 'lead-005', customerName: 'Lisa
Thompson', channel: 'whatsapp', direction: 'inbound',
content: 'That is helpful, thank you. I need to check with
my insurance first. I will get back to you.', date:
'2026-11-05T09:20:00', status: 'read' },
olioceta-crm123-upload\src\data\demo-data.ts:408:
lastMessageDate: '2026-11-08T13:00:00',
olioceta-crm123-upload\src\data\demo-data.ts:410:      { id:
'msg-011', leadId: 'lead-010', customerName: 'Thomas Brown',
channel: 'sms', direction: 'outbound', content: 'Sunshine
Dental: Your comprehensive dental exam is confirmed for Nov
11 at 10:00 AM. We offer sedation options for patient
comfort. Reply CONFIRM or call (555) 234-5678.', date:
'2026-11-08T13:00:00', status: 'delivered' },
olioceta-crm123-upload\src\data\demo-data.ts:419:
startDate: '2026-10-15', description: 'Reaching out to
patients who have not visited in over 12 months to offer a
special cleaning and checkup package.',
olioceta-crm123-upload\src\data\demo-data.ts:428:      { id:
'cc-001', name: 'Angela Foster', phone: '+1 (555) 300-0001',
email: 'afoster@email.com', status: 'Appointment Booked',
lastContact: '2026-11-05', outcome: 'Booked cleaning',
lastVisit: '2025-06-15', treatmentHistory: 'Cleaning,
filling', reactivationOffer: '$99 Cleaning Special',
responseDate: '2026-11-03' },
olioceta-crm123-upload\src\data\demo-data.ts:429:      { id:
'cc-002', name: 'Mark Stevens', phone: '+1 (555) 300-0002',
status: 'Contacted — No Response', lastContact:
'2026-10-28', lastVisit: '2025-03-20', treatmentHistory:
'Cleaning', reactivationOffer: '$99 Cleaning Special' },
olioceta-crm123-upload\src\data\demo-data.ts:430:      { id:
'cc-003', name: 'Diana Powell', phone: '+1 (555) 300-0003',
email: 'dpowell@email.com', status: 'Declined', lastContact:
'2026-10-22', outcome: 'Has new dentist', lastVisit:
'2024-11-10', treatmentHistory: 'Cleaning, whitening',
reactivationOffer: '$99 Cleaning Special', responseDate:
'2026-10-22' },
olioceta-crm123-upload\src\data\demo-data.ts:431:      { id:
'cc-004', name: 'Kevin Wright', phone: '+1 (555) 300-0004',
status: 'Voicemail Left', lastContact: '2026-11-01',
lastVisit: '2025-01-08', treatmentHistory: 'Crown,
cleaning', reactivationOffer: '$99 Cleaning Special' },
olioceta-crm123-upload\src\data\demo-data.ts:432:      { id:
'cc-005', name: 'Rachel Green', phone: '+1 (555) 300-0005',
email: 'rgreen@email.com', status: 'Appointment Booked',
lastContact: '2026-11-06', outcome: 'Booked cleaning +
whitening', lastVisit: '2025-08-22', treatmentHistory:
'Cleaning', reactivationOffer: '$99 Cleaning Special',
responseDate: '2026-11-06' },
olioceta-crm123-upload\src\data\demo-data.ts:444:
startDate: '2026-11-01', description: 'Holiday season
promotion for teeth whitening at discounted rates.',
olioceta-crm123-upload\src\data\demo-data.ts:452:      { id:
'cc-010', name: 'Sarah Johnson', phone: '+1 (555) 111-2001',
email: 'sarah.j@email.com', status: 'Consultation
Scheduled', lastContact: '2026-11-08', outcome: 'Booked
consultation', adSource: 'Meta Ads', promoCode: 'HOLIDAY25',
discountApplied: '25% off' },
olioceta-crm123-upload\src\data\demo-data.ts:453:      { id:
'cc-011', name: 'Nina Patel', phone: '+1 (555) 300-0010',
status: 'Interested — Follow-up', lastContact: '2026-11-07',
adSource: 'Google Ads', promoCode: 'HOLIDAY25' },
olioceta-crm123-upload\src\data\demo-data.ts:454:      { id:
'cc-012', name: 'Carlos Mendez', phone: '+1 (555) 300-0011',
email: 'cmendez@email.com', status: 'Contacted',
lastContact: '2026-11-06', adSource: 'Meta Ads', promoCode:
'HOLIDAY25' },
olioceta-crm123-upload\src\data\demo-data.ts:470:    status:
'active', totalExecutions: 156, successfulExecutions: 142,
failedExecutions: 14, lastRun: '2026-11-09T10:05:00',
olioceta-crm123-upload\src\data\demo-data.ts:472:      { id:
'ae-001', date: '2026-11-09T10:05:00', status: 'success',
relatedCustomer: 'Emma Rodriguez', message: 'AI call placed
— left voicemail.' },
olioceta-crm123-upload\src\data\demo-data.ts:473:      { id:
'ae-002', date: '2026-11-08T16:48:00', status: 'success',
relatedCustomer: 'Amanda Wilson', message: 'AI call answered
— pricing info discussed.' },
olioceta-crm123-upload\src\data\demo-data.ts:474:      { id:
'ae-003', date: '2026-11-08T09:12:00', status: 'failed',
message: 'Call could not be placed — phone number format
invalid.' },
olioceta-crm123-upload\src\data\demo-data.ts:479:    status:
'active', totalExecutions: 312, successfulExecutions: 298,
failedExecutions: 14, lastRun: '2026-11-09T08:45:00',
olioceta-crm123-upload\src\data\demo-data.ts:481:      { id:
'ae-004', date: '2026-11-09T08:45:00', status: 'success',
relatedCustomer: 'Walk-in Caller', message: 'Call answered
and routed to voicemail (outside hours).' },
olioceta-crm123-upload\src\data\demo-data.ts:482:      { id:
'ae-005', date: '2026-11-08T11:20:00', status: 'success',
relatedCustomer: 'Christopher Taylor', message: 'Appointment
booked for broken tooth.' },
olioceta-crm123-upload\src\data\demo-data.ts:487:    status:
'active', totalExecutions: 48, successfulExecutions: 45,
failedExecutions: 3, lastRun: '2026-11-08T17:30:00',
olioceta-crm123-upload\src\data\demo-data.ts:489:      { id:
'ae-006', date: '2026-11-08T17:30:00', status: 'success',
message: 'WhatsApp sent to missed caller — number ending in
4521.' },
olioceta-crm123-upload\src\data\demo-data.ts:490:      { id:
'ae-007', date: '2026-11-07T12:00:00', status: 'failed',
message: 'WhatsApp delivery failed — number not on
WhatsApp.' },
olioceta-crm123-upload\src\data\demo-data.ts:495:    status:
'active', totalExecutions: 89, successfulExecutions: 86,
failedExecutions: 3, lastRun: '2026-11-08T14:00:00',
olioceta-crm123-upload\src\data\demo-data.ts:497:      { id:
'ae-008', date: '2026-11-08T14:00:00', status: 'success',
relatedCustomer: 'Sarah Johnson', message: 'WhatsApp
reminder sent for Nov 12 appointment.' },
olioceta-crm123-upload\src\data\demo-data.ts:498:      { id:
'ae-009', date: '2026-11-08T08:00:00', status: 'success',
relatedCustomer: 'Thomas Brown', message: 'SMS reminder sent
for Nov 11 appointment.' },
olioceta-crm123-upload\src\data\demo-data.ts:499:      { id:
'ae-010', date: '2026-11-07T14:00:00', status: 'failed',
relatedCustomer: 'Unknown', message: 'Appointment reminder
could not be delivered — customer phone unreachable.' },
olioceta-crm123-upload\src\data\demo-data.ts:504:    status:
'active', totalExecutions: 67, successfulExecutions: 62,
failedExecutions: 5, lastRun: '2026-11-08T10:00:00',
olioceta-crm123-upload\src\data\demo-data.ts:506:      { id:
'ae-011', date: '2026-11-08T10:00:00', status: 'success',
relatedCustomer: 'Michael Chen', message: 'Follow-up
WhatsApp sent about family consultation.' },
olioceta-crm123-upload\src\data\demo-data.ts:511:    status:
'active', totalExecutions: 34, successfulExecutions: 31,
failedExecutions: 3, lastRun: '2026-11-04T16:00:00',
olioceta-crm123-upload\src\data\demo-data.ts:513:      { id:
'ae-012', date: '2026-11-04T16:00:00', status: 'success',
relatedCustomer: 'Robert Davis', message: 'Review request
sent. Patient left 5-star review.' },
olioceta-crm123-upload\src\data\demo-data.ts:520:  //
November 2026 (Current Month)
olioceta-crm123-upload\src\data\demo-data.ts:527:    date:
'2026-11-01',
olioceta-crm123-upload\src\data\demo-data.ts:539:    date:
'2026-11-01',
olioceta-crm123-upload\src\data\demo-data.ts:551:    date:
'2026-11-01',
olioceta-crm123-upload\src\data\demo-data.ts:564:    date:
'2026-11-01',
olioceta-crm123-upload\src\data\demo-data.ts:577:    date:
'2026-11-01',
olioceta-crm123-upload\src\data\demo-data.ts:590:    date:
'2026-11-01',
olioceta-crm123-upload\src\data\demo-data.ts:602:    date:
'2026-11-01',
olioceta-crm123-upload\src\data\demo-data.ts:614:    date:
'2026-11-01',
olioceta-crm123-upload\src\data\demo-data.ts:621:  //
October 2026 (Previous Month)
olioceta-crm123-upload\src\data\demo-data.ts:628:    date:
'2026-10-01',
olioceta-crm123-upload\src\data\demo-data.ts:640:    date:
'2026-10-01',
olioceta-crm123-upload\src\data\demo-data.ts:652:    date:
'2026-10-01',
olioceta-crm123-upload\src\data\demo-data.ts:665:    date:
'2026-10-01',
olioceta-crm123-upload\src\data\demo-data.ts:678:    date:
'2026-10-01',
olioceta-crm123-upload\src\data\demo-data.ts:691:    date:
'2026-10-01',
olioceta-crm123-upload\src\data\demo-data.ts:703:    date:
'2026-10-01',
olioceta-crm123-upload\src\data\demo-data.ts:715:    date:
'2026-10-01',
olioceta-crm123-upload\src\data\demo-data.ts:722:  //
September 2026
olioceta-crm123-upload\src\data\demo-data.ts:729:    date:
'2026-09-01',
olioceta-crm123-upload\src\data\demo-data.ts:741:    date:
'2026-09-01',
olioceta-crm123-upload\src\data\demo-data.ts:753:    date:
'2026-09-01',
olioceta-crm123-upload\src\data\demo-data.ts:766:    date:
'2026-09-01',
olioceta-crm123-upload\src\data\demo-data.ts:778:    date:
'2026-09-01',
olioceta-crm123-upload\src\data\demo-data.ts:790:    date:
'2026-09-01',
olioceta-crm123-upload\src\data\demo-data.ts:797:  // August
2026
olioceta-crm123-upload\src\data\demo-data.ts:804:    date:
'2026-08-01',
olioceta-crm123-upload\src\data\demo-data.ts:816:    date:
'2026-08-01',
olioceta-crm123-upload\src\data\demo-data.ts:828:    date:
'2026-08-01',
olioceta-crm123-upload\src\data\demo-data.ts:841:    date:
'2026-08-01',
olioceta-crm123-upload\src\data\demo-data.ts:853:    date:
'2026-08-01',
olioceta-crm123-upload\src\data\demo-data.ts:865:    date:
'2026-08-01',
olioceta-crm123-upload\src\data\demo-data.ts:872:  // July
2026
olioceta-crm123-upload\src\data\demo-data.ts:879:    date:
'2026-07-01',
olioceta-crm123-upload\src\data\demo-data.ts:891:    date:
'2026-07-01',
olioceta-crm123-upload\src\data\demo-data.ts:903:    date:
'2026-07-01',
olioceta-crm123-upload\src\data\demo-data.ts:916:    date:
'2026-07-01',
olioceta-crm123-upload\src\data\demo-data.ts:928:    date:
'2026-07-01',
olioceta-crm123-upload\src\data\demo-data.ts:940:    date:
'2026-07-01',
olioceta-crm123-upload\src\data\demo-data.ts:947:  // June
2026
olioceta-crm123-upload\src\data\demo-data.ts:954:    date:
'2026-06-01',
olioceta-crm123-upload\src\data\demo-data.ts:966:    date:
'2026-06-01',
olioceta-crm123-upload\src\data\demo-data.ts:978:    date:
'2026-06-01',
olioceta-crm123-upload\src\data\demo-data.ts:991:    date:
'2026-06-01',
olioceta-crm123-upload\src\data\demo-data.ts:1003:    date:
'2026-06-01',
olioceta-crm123-upload\src\data\demo-data.ts:1015:    date:
'2026-06-01',
olioceta-crm123-upload\src\data\demo-data.ts:1025:  { id:
'act-001', leadId: 'lead-001', type: 'form_submission',
description: 'Sarah Johnson submitted a contact form via
Meta ad.', date: '2026-11-01T09:15:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1026:  { id:
'act-002', leadId: 'lead-001', type: 'call', description:
'AI follow-up call answered. Discussed whitening options.',
date: '2026-11-01T10:30:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1027:  { id:
'act-003', leadId: 'lead-001', type: 'appointment',
description: 'Consultation booked for Nov 12 at 2:00 PM.',
date: '2026-11-01T10:35:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1028:  { id:
'act-004', leadId: 'lead-001', type: 'message', description:
'WhatsApp appointment confirmation sent.', date:
'2026-11-08T09:00:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1029:  { id:
'act-005', leadId: 'lead-001', type: 'message', description:
'Sarah confirmed appointment via WhatsApp.', date:
'2026-11-08T10:15:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1030:  { id:
'act-006', leadId: 'lead-004', type: 'call', description:
'James Williams called about toothache. AI receptionist
handled.', date: '2026-11-02T08:32:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1031:  { id:
'act-007', leadId: 'lead-004', type: 'appointment',
description: 'Initial consultation booked for Nov 4.', date:
'2026-11-02T08:35:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1032:  { id:
'act-008', leadId: 'lead-004', type: 'appointment',
description: 'Consultation completed. Root canal
recommended.', date: '2026-11-04T15:30:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1033:  { id:
'act-009', leadId: 'lead-004', type: 'deal', description:
'Deal created — root canal treatment plan ($2,800).', date:
'2026-11-04T16:00:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1034:  { id:
'act-010', leadId: 'lead-006', type: 'appointment',
description: 'Whitening session 2 completed.', date:
'2026-11-01T11:45:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1035:  { id:
'act-011', leadId: 'lead-006', type: 'deal', description:
'Deal won — $1,200 whitening package. Full payment
collected.', date: '2026-11-01T12:00:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1036:  { id:
'act-012', leadId: 'lead-010', type: 'call', description:
'AI call — discussed comprehensive dental work and sedation
options.', date: '2026-10-26T11:00:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1037:  { id:
'act-013', leadId: 'lead-010', type: 'appointment',
description: 'Comprehensive exam booked for Nov 11.', date:
'2026-10-26T11:05:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1038:  { id:
'act-014', leadId: 'lead-003', type: 'form_submission',
description: 'Emma Rodriguez submitted contact form about
dental implants.', date: '2026-11-08T16:45:00' },
olioceta-crm123-upload\src\data\demo-data.ts:1039:  { id:
'act-015', leadId: 'lead-003', type: 'call', description:
'AI follow-up call — left voicemail.', date:
'2026-11-09T10:00:00' },
olioceta-crm123-upload\src\pages\Costs.tsx:100:      if
(monthParam === 'Nov' || monthParam === '2026-11')
setDateFilter('current_month');
olioceta-crm123-upload\src\pages\Costs.tsx:101:      else if
(monthParam === 'Oct' || monthParam === '2026-10')
setDateFilter('previous_month');
olioceta-crm123-upload\src\pages\Costs.tsx:127:
return c.date.startsWith('2026-11');
olioceta-crm123-upload\src\pages\Costs.tsx:130:
return c.date.startsWith('2026-10');
olioceta-crm123-upload\src\pages\Costs.tsx:133:
return ['2026-09', '2026-10', '2026-11'].some(m =>
c.date.startsWith(m));
olioceta-crm123-upload\src\pages\Costs.tsx:136:
return ['2026-06', '2026-07', '2026-08', '2026-09',
'2026-10', '2026-11'].some(m => c.date.startsWith(m));
olioceta-crm123-upload\src\pages\Costs.tsx:139:
return c.date.startsWith('2026');
olioceta-crm123-upload\src\pages\Costs.tsx:253:    const
months = ['2026-06', '2026-07', '2026-08', '2026-09',
'2026-10', '2026-11'];
olioceta-crm123-upload\src\pages\Costs.tsx:255:
'2026-06': 'Jun',
olioceta-crm123-upload\src\pages\Costs.tsx:256:
'2026-07': 'Jul',
olioceta-crm123-upload\src\pages\Costs.tsx:257:
'2026-08': 'Aug',
olioceta-crm123-upload\src\pages\Costs.tsx:258:
'2026-09': 'Sep',
olioceta-crm123-upload\src\pages\Costs.tsx:259:
'2026-10': 'Oct',
olioceta-crm123-upload\src\pages\Costs.tsx:260:
'2026-11': 'Nov',
olioceta-crm123-upload\src\pages\Costs.tsx:391:
<option value="current_month">Current Month (Nov
2026)</option>
olioceta-crm123-upload\src\pages\Costs.tsx:392:
<option value="previous_month">Previous Month (Oct
2026)</option>
olioceta-crm123-upload\src\pages\Costs.tsx:393:
<option value="last_3_months">Last 3 Months (Sep - Nov
2026)</option>
olioceta-crm123-upload\src\pages\Costs.tsx:394:
<option value="last_6_months">Last 6 Months (Jun - Nov
2026)</option>
olioceta-crm123-upload\src\pages\Costs.tsx:395:
<option value="year_to_date">Year to Date (2026)</option>
olioceta-crm123-upload\src\pages\Meetings.tsx:83:  const
[formDate, setFormDate] = useState('2026-11-12');
olioceta-crm123-upload\src\pages\Meetings.tsx:222:
isToday: formatISODate(d) === '2026-11-11',
olioceta-crm123-upload\src\pages\Meetings.tsx:732:
   const isToday = item.dateStr === '2026-11-11';
olioceta-crm123-upload\src\pages\Overview.tsx:332:
   <option value="current_month">Current Month (Nov
2026)</option>
olioceta-crm123-upload\src\pages\Overview.tsx:333:
   <option value="prior_month">Prior Month (Oct
2026)</option>
olioceta-crm123-upload\src\pages\Overview.tsx:335:
   <option value="year_to_date">Year to Date (2026)</option>
olioceta-crm123-upload\src\pages\Settings.tsx:1488:
"date": "2026-11-25",
olioceta-crm123-upload\src\pages\Settings.tsx:1524:  "date":
"2026-11-26",
olioceta-crm123-upload\src\utils\dateFilters.ts:5:// Anchor
demo reference date to November 9, 2026
olioceta-crm123-upload\src\utils\dateFilters.ts:6:export
const DEMO_NOW = new Date(2026, 10, 9, 23, 59, 59);
server\config.ts:11:  jwtSecret: process.env.JWT_SECRET ||
'olioceta-crm-super-secret-jwt-key-2026',
server\testServer.ts:208:        date: '2026-11-28',
src\data\demo-data.ts:44:    dateReceived:
'2026-11-01T09:15:00', lastActivity: '2026-11-08T14:30:00',
src\data\demo-data.ts:56:    dateReceived:
'2026-11-03T11:22:00', lastActivity: '2026-11-07T10:15:00',
src\data\demo-data.ts:68:    dateReceived:
'2026-11-08T16:45:00', lastActivity: '2026-11-08T16:45:00',
src\data\demo-data.ts:79:    dateReceived:
'2026-11-02T08:30:00', lastActivity: '2026-11-06T11:00:00',
src\data\demo-data.ts:91:    dateReceived:
'2026-10-28T13:10:00', lastActivity: '2026-11-05T09:20:00',
src\data\demo-data.ts:103:    dateReceived:
'2026-10-15T10:00:00', lastActivity: '2026-11-04T15:30:00',
src\data\demo-data.ts:114:    dateReceived:
'2026-11-09T08:00:00', lastActivity: '2026-11-09T08:00:00',
src\data\demo-data.ts:124:    dateReceived:
'2026-10-20T14:30:00', lastActivity: '2026-10-25T11:00:00',
src\data\demo-data.ts:135:    dateReceived:
'2026-11-05T10:00:00', lastActivity: '2026-11-07T16:45:00',
src\data\demo-data.ts:146:    dateReceived:
'2026-10-25T09:00:00', lastActivity: '2026-11-08T13:00:00',
src\data\demo-data.ts:158:    dateReceived:
'2026-11-06T12:00:00', lastActivity: '2026-11-08T10:30:00',
src\data\demo-data.ts:169:    dateReceived:
'2026-10-30T15:20:00', lastActivity: '2026-11-07T09:00:00',
src\data\demo-data.ts:183:    type: 'Whitening
Consultation', date: '2026-11-12', time: '14:00', duration:
30,
src\data\demo-data.ts:187:      { date:
'2026-11-11T14:00:00', method: 'WhatsApp', status: 'Sent' },
src\data\demo-data.ts:188:      { date:
'2026-11-12T08:00:00', method: 'SMS', status: 'Scheduled' },
src\data\demo-data.ts:193:    type: 'Comprehensive Exam',
date: '2026-11-11', time: '10:00', duration: 60,
src\data\demo-data.ts:197:      { date:
'2026-11-10T10:00:00', method: 'WhatsApp', status: 'Sent' },
src\data\demo-data.ts:202:    type: 'Emergency — Crown
Consultation', date: '2026-11-13', time: '09:00', duration:
45,
src\data\demo-data.ts:206:      { date:
'2026-11-12T09:00:00', method: 'SMS', status: 'Scheduled' },
src\data\demo-data.ts:211:    type: 'Teeth Whitening —
Session 2', date: '2026-11-01', time: '11:00', duration: 45,
src\data\demo-data.ts:217:      { date:
'2026-10-31T11:00:00', method: 'WhatsApp', status: 'Sent' },
src\data\demo-data.ts:222:    type: 'Initial Consultation',
date: '2026-11-04', time: '15:00', duration: 30,
src\data\demo-data.ts:228:      { date:
'2026-11-03T15:00:00', method: 'SMS', status: 'Sent' },
src\data\demo-data.ts:233:    type: 'Dental Cleaning', date:
'2026-10-28', time: '09:00', duration: 30,
src\data\demo-data.ts:240:    type: 'Family Consultation',
date: '2026-11-15', time: '10:00', duration: 45,
src\data\demo-data.ts:253:    createdDate: '2026-10-18',
closedDate: '2026-11-01',
src\data\demo-data.ts:259:    potentialValue: 1500,
createdDate: '2026-11-08', followUpDate: '2026-11-12',
src\data\demo-data.ts:265:    potentialValue: 2800,
createdDate: '2026-11-04', followUpDate: '2026-11-10',
src\data\demo-data.ts:272:    createdDate: '2026-10-22',
closedDate: '2026-10-25',
src\data\demo-data.ts:278:    potentialValue: 4500,
createdDate: '2026-11-08', followUpDate: '2026-11-11',
src\data\demo-data.ts:287:    date: '2026-11-01T10:30:00',
duration: 185, cost: 0.42, outcome: 'answered',
src\data\demo-data.ts:297:    date: '2026-11-02T08:32:00',
duration: 142, cost: 0.35, outcome: 'answered',
src\data\demo-data.ts:307:    date: '2026-11-03T14:15:00',
duration: 0, cost: 0.05, outcome: 'no_answer',
src\data\demo-data.ts:314:    date: '2026-11-04T10:00:00',
duration: 210, cost: 0.48, outcome: 'answered',
src\data\demo-data.ts:324:    date: '2026-10-26T11:00:00',
duration: 320, cost: 0.72, outcome: 'answered',
src\data\demo-data.ts:334:    date: '2026-10-29T09:30:00',
duration: 195, cost: 0.44, outcome: 'answered',
src\data\demo-data.ts:344:    date: '2026-10-21T10:00:00',
duration: 95, cost: 0.22, outcome: 'answered',
src\data\demo-data.ts:351:    date: '2026-11-07T14:00:00',
duration: 160, cost: 0.38, outcome: 'answered',
src\data\demo-data.ts:361:    date: '2026-10-30T15:22:00',
duration: 130, cost: 0.32, outcome: 'answered',
src\data\demo-data.ts:370:    date: '2026-11-09T10:00:00',
duration: 0, cost: 0.05, outcome: 'voicemail',
src\data\demo-data.ts:380:    lastMessageDate:
'2026-11-08T14:30:00',
src\data\demo-data.ts:382:      { id: 'msg-001', leadId:
'lead-001', customerName: 'Sarah Johnson', channel:
'whatsapp', direction: 'outbound', content: 'Hi Sarah! 👋
This is Sunshine Dental Care. Your whitening consultation is
confirmed for Tuesday, Nov 12 at 2:00 PM with Dr. Martinez.
Reply YES to confirm or RESCHEDULE to change.', date:
'2026-11-08T09:00:00', status: 'read' },
src\data\demo-data.ts:383:      { id: 'msg-002', leadId:
'lead-001', customerName: 'Sarah Johnson', channel:
'whatsapp', direction: 'inbound', content: 'YES, confirmed!
Looking forward to it. Is there anything I should prepare?',
date: '2026-11-08T10:15:00', status: 'read' },
src\data\demo-data.ts:384:      { id: 'msg-003', leadId:
'lead-001', customerName: 'Sarah Johnson', channel:
'whatsapp', direction: 'outbound', content: 'Great! No
special preparation needed. Just bring your insurance card
and arrive 10 minutes early to fill out a short form. See
you Tuesday! 😊', date: '2026-11-08T14:30:00', status:
'delivered' },
src\data\demo-data.ts:389:    lastMessageDate:
'2026-11-07T10:15:00',
src\data\demo-data.ts:391:      { id: 'msg-004', leadId:
'lead-002', customerName: 'Michael Chen', channel:
'whatsapp', direction: 'outbound', content: 'Hi Michael!
Thanks for your interest in Sunshine Dental Care. We offer
family dental packages and have Saturday hours. Would you
like to book a family consultation?', date:
'2026-11-05T11:00:00', status: 'read' },
src\data\demo-data.ts:392:      { id: 'msg-005', leadId:
'lead-002', customerName: 'Michael Chen', channel:
'whatsapp', direction: 'inbound', content: 'Hi! Yes, we need
a dentist for our family. My kids are 8 and 11. Do you see
children that age?', date: '2026-11-05T12:30:00', status:
'read' },
src\data\demo-data.ts:393:      { id: 'msg-006', leadId:
'lead-002', customerName: 'Michael Chen', channel:
'whatsapp', direction: 'outbound', content: 'Absolutely! Dr.
Martinez sees patients of all ages. We have a
family-friendly environment with kid-friendly amenities.
Saturday Nov 15 at 10 AM works for a family consultation.
Shall I book it?', date: '2026-11-06T09:00:00', status:
'read' },
src\data\demo-data.ts:394:      { id: 'msg-007', leadId:
'lead-002', customerName: 'Michael Chen', channel:
'whatsapp', direction: 'inbound', content: 'That works!
Please book it. What insurance do you accept?', date:
'2026-11-07T10:15:00', status: 'read' },
src\data\demo-data.ts:399:    lastMessageDate:
'2026-11-05T09:20:00',
src\data\demo-data.ts:401:      { id: 'msg-008', leadId:
'lead-005', customerName: 'Lisa Thompson', channel:
'whatsapp', direction: 'inbound', content: 'Hi, I am
interested in Invisalign. How much does it cost and how long
does treatment take?', date: '2026-10-28T13:10:00', status:
'read' },
src\data\demo-data.ts:402:      { id: 'msg-009', leadId:
'lead-005', customerName: 'Lisa Thompson', channel:
'whatsapp', direction: 'outbound', content: 'Hi Lisa!
Invisalign treatment at Sunshine Dental typically ranges
from $3,500-$6,000 depending on complexity. Treatment
usually takes 6-18 months. We offer free consultations and
payment plans! Would you like to schedule one?', date:
'2026-10-28T14:00:00', status: 'read' },
src\data\demo-data.ts:403:      { id: 'msg-010', leadId:
'lead-005', customerName: 'Lisa Thompson', channel:
'whatsapp', direction: 'inbound', content: 'That is helpful,
thank you. I need to check with my insurance first. I will
get back to you.', date: '2026-11-05T09:20:00', status:
'read' },
src\data\demo-data.ts:408:    lastMessageDate:
'2026-11-08T13:00:00',
src\data\demo-data.ts:410:      { id: 'msg-011', leadId:
'lead-010', customerName: 'Thomas Brown', channel: 'sms',
direction: 'outbound', content: 'Sunshine Dental: Your
comprehensive dental exam is confirmed for Nov 11 at 10:00
AM. We offer sedation options for patient comfort. Reply
CONFIRM or call (555) 234-5678.', date:
'2026-11-08T13:00:00', status: 'delivered' },
src\data\demo-data.ts:419:    startDate: '2026-10-15',
description: 'Reaching out to patients who have not visited
in over 12 months to offer a special cleaning and checkup
package.',
src\data\demo-data.ts:428:      { id: 'cc-001', name:
'Angela Foster', phone: '+1 (555) 300-0001', email:
'afoster@email.com', status: 'Appointment Booked',
lastContact: '2026-11-05', outcome: 'Booked cleaning',
lastVisit: '2025-06-15', treatmentHistory: 'Cleaning,
filling', reactivationOffer: '$99 Cleaning Special',
responseDate: '2026-11-03' },
src\data\demo-data.ts:429:      { id: 'cc-002', name: 'Mark
Stevens', phone: '+1 (555) 300-0002', status: 'Contacted —
No Response', lastContact: '2026-10-28', lastVisit:
'2025-03-20', treatmentHistory: 'Cleaning',
reactivationOffer: '$99 Cleaning Special' },
src\data\demo-data.ts:430:      { id: 'cc-003', name: 'Diana
Powell', phone: '+1 (555) 300-0003', email:
'dpowell@email.com', status: 'Declined', lastContact:
'2026-10-22', outcome: 'Has new dentist', lastVisit:
'2024-11-10', treatmentHistory: 'Cleaning, whitening',
reactivationOffer: '$99 Cleaning Special', responseDate:
'2026-10-22' },
src\data\demo-data.ts:431:      { id: 'cc-004', name: 'Kevin
Wright', phone: '+1 (555) 300-0004', status: 'Voicemail
Left', lastContact: '2026-11-01', lastVisit: '2025-01-08',
treatmentHistory: 'Crown, cleaning', reactivationOffer: '$99
Cleaning Special' },
src\data\demo-data.ts:432:      { id: 'cc-005', name:
'Rachel Green', phone: '+1 (555) 300-0005', email:
'rgreen@email.com', status: 'Appointment Booked',
lastContact: '2026-11-06', outcome: 'Booked cleaning +
whitening', lastVisit: '2025-08-22', treatmentHistory:
'Cleaning', reactivationOffer: '$99 Cleaning Special',
responseDate: '2026-11-06' },
src\data\demo-data.ts:444:    startDate: '2026-11-01',
description: 'Holiday season promotion for teeth whitening
at discounted rates.',
src\data\demo-data.ts:452:      { id: 'cc-010', name: 'Sarah
Johnson', phone: '+1 (555) 111-2001', email:
'sarah.j@email.com', status: 'Consultation Scheduled',
lastContact: '2026-11-08', outcome: 'Booked consultation',
adSource: 'Meta Ads', promoCode: 'HOLIDAY25',
discountApplied: '25% off' },
src\data\demo-data.ts:453:      { id: 'cc-011', name: 'Nina
Patel', phone: '+1 (555) 300-0010', status: 'Interested —
Follow-up', lastContact: '2026-11-07', adSource: 'Google
Ads', promoCode: 'HOLIDAY25' },
src\data\demo-data.ts:454:      { id: 'cc-012', name:
'Carlos Mendez', phone: '+1 (555) 300-0011', email:
'cmendez@email.com', status: 'Contacted', lastContact:
'2026-11-06', adSource: 'Meta Ads', promoCode: 'HOLIDAY25' },
src\data\demo-data.ts:470:    status: 'active',
totalExecutions: 156, successfulExecutions: 142,
failedExecutions: 14, lastRun: '2026-11-09T10:05:00',
src\data\demo-data.ts:472:      { id: 'ae-001', date:
'2026-11-09T10:05:00', status: 'success', relatedCustomer:
'Emma Rodriguez', message: 'AI call placed — left
voicemail.' },
src\data\demo-data.ts:473:      { id: 'ae-002', date:
'2026-11-08T16:48:00', status: 'success', relatedCustomer:
'Amanda Wilson', message: 'AI call answered — pricing info
discussed.' },
src\data\demo-data.ts:474:      { id: 'ae-003', date:
'2026-11-08T09:12:00', status: 'failed', message: 'Call
could not be placed — phone number format invalid.' },
src\data\demo-data.ts:479:    status: 'active',
totalExecutions: 312, successfulExecutions: 298,
failedExecutions: 14, lastRun: '2026-11-09T08:45:00',
src\data\demo-data.ts:481:      { id: 'ae-004', date:
'2026-11-09T08:45:00', status: 'success', relatedCustomer:
'Walk-in Caller', message: 'Call answered and routed to
voicemail (outside hours).' },
src\data\demo-data.ts:482:      { id: 'ae-005', date:
'2026-11-08T11:20:00', status: 'success', relatedCustomer:
'Christopher Taylor', message: 'Appointment booked for
broken tooth.' },
src\data\demo-data.ts:487:    status: 'active',
totalExecutions: 48, successfulExecutions: 45,
failedExecutions: 3, lastRun: '2026-11-08T17:30:00',
src\data\demo-data.ts:489:      { id: 'ae-006', date:
'2026-11-08T17:30:00', status: 'success', message: 'WhatsApp
sent to missed caller — number ending in 4521.' },
src\data\demo-data.ts:490:      { id: 'ae-007', date:
'2026-11-07T12:00:00', status: 'failed', message: 'WhatsApp
delivery failed — number not on WhatsApp.' },
src\data\demo-data.ts:495:    status: 'active',
totalExecutions: 89, successfulExecutions: 86,
failedExecutions: 3, lastRun: '2026-11-08T14:00:00',
src\data\demo-data.ts:497:      { id: 'ae-008', date:
'2026-11-08T14:00:00', status: 'success', relatedCustomer:
'Sarah Johnson', message: 'WhatsApp reminder sent for Nov 12
appointment.' },
src\data\demo-data.ts:498:      { id: 'ae-009', date:
'2026-11-08T08:00:00', status: 'success', relatedCustomer:
'Thomas Brown', message: 'SMS reminder sent for Nov 11
appointment.' },
src\data\demo-data.ts:499:      { id: 'ae-010', date:
'2026-11-07T14:00:00', status: 'failed', relatedCustomer:
'Unknown', message: 'Appointment reminder could not be
delivered — customer phone unreachable.' },
src\data\demo-data.ts:504:    status: 'active',
totalExecutions: 67, successfulExecutions: 62,
failedExecutions: 5, lastRun: '2026-11-08T10:00:00',
src\data\demo-data.ts:506:      { id: 'ae-011', date:
'2026-11-08T10:00:00', status: 'success', relatedCustomer:
'Michael Chen', message: 'Follow-up WhatsApp sent about
family consultation.' },
src\data\demo-data.ts:511:    status: 'active',
totalExecutions: 34, successfulExecutions: 31,
failedExecutions: 3, lastRun: '2026-11-04T16:00:00',
src\data\demo-data.ts:513:      { id: 'ae-012', date:
'2026-11-04T16:00:00', status: 'success', relatedCustomer:
'Robert Davis', message: 'Review request sent. Patient left
5-star review.' },
src\data\demo-data.ts:520:  // November 2026 (Current Month)
src\data\demo-data.ts:527:    date: '2026-11-01',
src\data\demo-data.ts:539:    date: '2026-11-01',
src\data\demo-data.ts:551:    date: '2026-11-01',
src\data\demo-data.ts:564:    date: '2026-11-01',
src\data\demo-data.ts:577:    date: '2026-11-01',
src\data\demo-data.ts:590:    date: '2026-11-01',
src\data\demo-data.ts:602:    date: '2026-11-01',
src\data\demo-data.ts:614:    date: '2026-11-01',
src\data\demo-data.ts:621:  // October 2026 (Previous Month)
src\data\demo-data.ts:628:    date: '2026-10-01',
src\data\demo-data.ts:640:    date: '2026-10-01',
src\data\demo-data.ts:652:    date: '2026-10-01',
src\data\demo-data.ts:665:    date: '2026-10-01',
src\data\demo-data.ts:678:    date: '2026-10-01',
src\data\demo-data.ts:691:    date: '2026-10-01',
src\data\demo-data.ts:703:    date: '2026-10-01',
src\data\demo-data.ts:715:    date: '2026-10-01',
src\data\demo-data.ts:722:  // September 2026
src\data\demo-data.ts:729:    date: '2026-09-01',
src\data\demo-data.ts:741:    date: '2026-09-01',
src\data\demo-data.ts:753:    date: '2026-09-01',
src\data\demo-data.ts:766:    date: '2026-09-01',
src\data\demo-data.ts:778:    date: '2026-09-01',
src\data\demo-data.ts:790:    date: '2026-09-01',
src\data\demo-data.ts:797:  // August 2026
src\data\demo-data.ts:804:    date: '2026-08-01',
src\data\demo-data.ts:816:    date: '2026-08-01',
src\data\demo-data.ts:828:    date: '2026-08-01',
src\data\demo-data.ts:841:    date: '2026-08-01',
src\data\demo-data.ts:853:    date: '2026-08-01',
src\data\demo-data.ts:865:    date: '2026-08-01',
src\data\demo-data.ts:872:  // July 2026
src\data\demo-data.ts:879:    date: '2026-07-01',
src\data\demo-data.ts:891:    date: '2026-07-01',
src\data\demo-data.ts:903:    date: '2026-07-01',
src\data\demo-data.ts:916:    date: '2026-07-01',
src\data\demo-data.ts:928:    date: '2026-07-01',
src\data\demo-data.ts:940:    date: '2026-07-01',
src\data\demo-data.ts:947:  // June 2026
src\data\demo-data.ts:954:    date: '2026-06-01',
src\data\demo-data.ts:966:    date: '2026-06-01',
src\data\demo-data.ts:978:    date: '2026-06-01',
src\data\demo-data.ts:991:    date: '2026-06-01',
src\data\demo-data.ts:1003:    date: '2026-06-01',
src\data\demo-data.ts:1015:    date: '2026-06-01',
src\data\demo-data.ts:1025:  { id: 'act-001', leadId:
'lead-001', type: 'form_submission', description: 'Sarah
Johnson submitted a contact form via Meta ad.', date:
'2026-11-01T09:15:00' },
src\data\demo-data.ts:1026:  { id: 'act-002', leadId:
'lead-001', type: 'call', description: 'AI follow-up call
answered. Discussed whitening options.', date:
'2026-11-01T10:30:00' },
src\data\demo-data.ts:1027:  { id: 'act-003', leadId:
'lead-001', type: 'appointment', description: 'Consultation
booked for Nov 12 at 2:00 PM.', date: '2026-11-01T10:35:00'
},
src\data\demo-data.ts:1028:  { id: 'act-004', leadId:
'lead-001', type: 'message', description: 'WhatsApp
appointment confirmation sent.', date: '2026-11-08T09:00:00'
},
src\data\demo-data.ts:1029:  { id: 'act-005', leadId:
'lead-001', type: 'message', description: 'Sarah confirmed
appointment via WhatsApp.', date: '2026-11-08T10:15:00' },
src\data\demo-data.ts:1030:  { id: 'act-006', leadId:
'lead-004', type: 'call', description: 'James Williams
called about toothache. AI receptionist handled.', date:
'2026-11-02T08:32:00' },
src\data\demo-data.ts:1031:  { id: 'act-007', leadId:
'lead-004', type: 'appointment', description: 'Initial
consultation booked for Nov 4.', date: '2026-11-02T08:35:00'
},
src\data\demo-data.ts:1032:  { id: 'act-008', leadId:
'lead-004', type: 'appointment', description: 'Consultation
completed. Root canal recommended.', date:
'2026-11-04T15:30:00' },
src\data\demo-data.ts:1033:  { id: 'act-009', leadId:
'lead-004', type: 'deal', description: 'Deal created — root
canal treatment plan ($2,800).', date: '2026-11-04T16:00:00'
},
src\data\demo-data.ts:1034:  { id: 'act-010', leadId:
'lead-006', type: 'appointment', description: 'Whitening
session 2 completed.', date: '2026-11-01T11:45:00' },
src\data\demo-data.ts:1035:  { id: 'act-011', leadId:
'lead-006', type: 'deal', description: 'Deal won — $1,200
whitening package. Full payment collected.', date:
'2026-11-01T12:00:00' },
src\data\demo-data.ts:1036:  { id: 'act-012', leadId:
'lead-010', type: 'call', description: 'AI call — discussed
comprehensive dental work and sedation options.', date:
'2026-10-26T11:00:00' },
src\data\demo-data.ts:1037:  { id: 'act-013', leadId:
'lead-010', type: 'appointment', description: 'Comprehensive
exam booked for Nov 11.', date: '2026-10-26T11:05:00' },
src\data\demo-data.ts:1038:  { id: 'act-014', leadId:
'lead-003', type: 'form_submission', description: 'Emma
Rodriguez submitted contact form about dental implants.',
date: '2026-11-08T16:45:00' },
src\data\demo-data.ts:1039:  { id: 'act-015', leadId:
'lead-003', type: 'call', description: 'AI follow-up call —
left voicemail.', date: '2026-11-09T10:00:00' },
src\pages\Costs.tsx:100:      if (monthParam === 'Nov' ||
monthParam === '2026-11') setDateFilter('current_month');
src\pages\Costs.tsx:101:      else if (monthParam === 'Oct'
|| monthParam === '2026-10') setDateFilter('previous_month');
src\pages\Costs.tsx:127:        return
c.date.startsWith('2026-11');
src\pages\Costs.tsx:130:        return
c.date.startsWith('2026-10');
src\pages\Costs.tsx:133:        return ['2026-09',
'2026-10', '2026-11'].some(m => c.date.startsWith(m));
src\pages\Costs.tsx:136:        return ['2026-06',
'2026-07', '2026-08', '2026-09', '2026-10',
'2026-11'].some(m => c.date.startsWith(m));
src\pages\Costs.tsx:139:        return
c.date.startsWith('2026');
src\pages\Costs.tsx:253:    const months = ['2026-06',
'2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
src\pages\Costs.tsx:255:      '2026-06': 'Jun',
src\pages\Costs.tsx:256:      '2026-07': 'Jul',
src\pages\Costs.tsx:257:      '2026-08': 'Aug',
src\pages\Costs.tsx:258:      '2026-09': 'Sep',
src\pages\Costs.tsx:259:      '2026-10': 'Oct',
src\pages\Costs.tsx:260:      '2026-11': 'Nov',
src\pages\Costs.tsx:391:              <option
value="current_month">Current Month (Nov 2026)</option>
src\pages\Costs.tsx:392:              <option
value="previous_month">Previous Month (Oct 2026)</option>
src\pages\Costs.tsx:393:              <option
value="last_3_months">Last 3 Months (Sep - Nov 2026)</option>
src\pages\Costs.tsx:394:              <option
value="last_6_months">Last 6 Months (Jun - Nov 2026)</option>
src\pages\Costs.tsx:395:              <option
value="year_to_date">Year to Date (2026)</option>
src\pages\Meetings.tsx:83:  const [formDate, setFormDate] =
useState('2026-11-12');
src\pages\Meetings.tsx:222:        isToday: formatISODate(d)
=== '2026-11-11',
src\pages\Meetings.tsx:732:              const isToday =
item.dateStr === '2026-11-11';
src\pages\Overview.tsx:332:              <option
value="current_month">Current Month (Nov 2026)</option>
src\pages\Overview.tsx:333:              <option
value="prior_month">Prior Month (Oct 2026)</option>
src\pages\Overview.tsx:335:              <option
value="year_to_date">Year to Date (2026)</option>
src\pages\Settings.tsx:1488:    "date": "2026-11-25",
src\pages\Settings.tsx:1524:  "date": "2026-11-26",
src\utils\dateFilters.ts:5:// Anchor demo reference date to
November 9, 2026
src\utils\dateFilters.ts:6:export const DEMO_NOW = new
Date(2026, 10, 9, 23, 59, 59);


PS C:\Users\ACER\.gemini\antigravity\brain\52d2063b-ea20-4ee9-8875-3924d7409bf4\scratch\extracted\olioceta-crm123-main> ff


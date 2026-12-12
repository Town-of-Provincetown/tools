import type { WorkspaceSnapshot } from '../types/domain';

export const MANAGER_EMAIL = 'harbormaster@provincetown-ma.gov';

export function createInitialSnapshot(): WorkspaceSnapshot {
  return {
    session: {
      persona: 'manager',
      activeUserId: 'u-elena'
    },
    vendors: [
      {
        id: 'v-cape-marine',
        name: 'Cape Marine & Pile Co.',
        notes: 'Prime marine & piling contractor; 3 team contacts registered.',
        createdAt: '2026-12-01T14:00:00Z'
      },
      {
        id: 'v-outer-cape',
        name: 'Outer Cape Piling LLC',
        notes: 'Regional marine piling and barge services.',
        createdAt: '2026-12-02T10:00:00Z'
      },
      {
        id: 'v-baystate',
        name: 'Baystate Waterfront Contracting',
        notes: 'Commercial pier & waterfront construction.',
        createdAt: '2026-12-03T11:00:00Z'
      },
      {
        id: 'v-plymouth',
        name: 'Plymouth Dredge & Marine',
        notes: 'Invited to MacMillan Pier piling bid.',
        createdAt: '2026-12-05T15:50:00Z'
      },
      {
        id: 'v-wellfleet',
        name: 'Wellfleet Marine Services',
        notes: 'Certified commercial outboard dealer and rigging yard.',
        createdAt: '2026-12-04T11:10:00Z'
      },
      {
        id: 'v-seacoast',
        name: 'Seacoast Electric MA',
        notes: 'Marine electrical and NEC Art. 555 shore power specialist.',
        createdAt: '2026-11-12T10:05:00Z'
      }
    ],
    users: [
      {
        id: 'u-elena',
        email: 'elena@capemarine.com',
        name: 'Elena Vance',
        vendorId: 'v-cape-marine',
        verifiedAt: '2026-12-02T14:15:00Z',
        createdAt: '2026-12-01T15:00:00Z'
      },
      {
        id: 'u-dispatch',
        email: 'dispatch@capemarine.com',
        name: 'Samir Patel',
        vendorId: 'v-cape-marine',
        verifiedAt: '2026-12-02T16:20:00Z',
        createdAt: '2026-12-02T16:15:00Z'
      },
      {
        id: 'u-rvance',
        email: 'rvance.marine@gmail.com',
        name: 'Ray Vance (Field Estimator)',
        vendorId: 'v-cape-marine',
        verifiedAt: '2026-12-03T08:10:00Z',
        createdAt: '2026-12-03T08:05:00Z'
      },
      {
        id: 'u-mark',
        email: 'm.sullivan@outercapepile.com',
        name: 'Mark Sullivan',
        vendorId: 'v-outer-cape',
        verifiedAt: '2026-12-03T09:40:00Z',
        createdAt: '2026-12-03T09:35:00Z'
      },
      {
        id: 'u-hannah',
        email: 'bids@baystatewaterfront.com',
        name: 'Hannah Park',
        vendorId: 'v-baystate',
        verifiedAt: '2026-12-04T11:20:00Z',
        createdAt: '2026-12-04T11:15:00Z'
      },
      {
        id: 'u-devon',
        email: 'pm@baystatewaterfront.com',
        name: 'Devon Brooks',
        vendorId: 'v-baystate',
        verifiedAt: null,
        createdAt: '2026-12-05T10:00:00Z'
      },
      {
        id: 'u-plymouth',
        email: 'estimating@plymouthdredge.com',
        name: 'Estimating Desk',
        vendorId: 'v-plymouth',
        verifiedAt: null,
        createdAt: '2026-12-05T16:00:00Z'
      },
      {
        id: 'u-dan',
        email: 'service@wellfleetmarine.com',
        name: 'Dan Kowalski',
        vendorId: 'v-wellfleet',
        verifiedAt: '2026-12-06T16:05:00Z',
        createdAt: '2026-12-06T16:00:00Z'
      },
      {
        id: 'u-tom',
        email: 'info@seacoastelectricma.com',
        name: 'Tom Mercer',
        vendorId: 'v-seacoast',
        verifiedAt: '2026-11-19T13:30:00Z',
        createdAt: '2026-11-12T10:15:00Z'
      },
      {
        id: 'u-joe',
        email: 'j.costa@provincetowndiving.com',
        name: 'Joe Costa',
        vendorId: null,
        verifiedAt: '2026-12-10T12:00:00Z',
        createdAt: '2026-12-10T11:55:00Z'
      }
    ],
    bids: [
      {
        id: 'bid-ptwn-2026-014',
        refCode: 'PTWN-2026-014',
        title: 'MacMillan Pier Floating Dock Piling Replacement',
        summary:
          'Remove 14 deteriorated timber guide pilings along the east float basin and drive replacement marine-grade fender pilings prior to spring ferry operations.',
        status: 'open',
        qaCutoffAt: '2027-01-09T17:00:00Z',
        dueAt: '2027-01-16T14:00:00Z',
        createdAt: '2026-12-01T15:00:00Z',
        requirements: [
          {
            id: 'req-101',
            code: 'REQ-01',
            title: 'Marine-Grade Timber & HDPE Sleeve Specification',
            category: 'Technical',
            mandatory: true,
            description:
              'Supply and drive 14 Class-A Southern Yellow Pine pilings (minimum 50 ft length, CCA 2.5 pcf marine treatment) fitted with 12 ft UV-stabilized HDPE wear sleeves at the tidal zone.',
            docRef: 'Spec Section 31 62 19'
          },
          {
            id: 'req-102',
            code: 'REQ-02',
            title: 'Massachusetts Prevailing Wage & Ch. 30 §39M Compliance',
            category: 'Compliance',
            mandatory: true,
            description:
              'Submit certified payroll compliance commitment, 5% bid deposit bond, and OSHA 10-hour cards for all marine barge crew operating at MacMillan Pier.',
            docRef: 'MA DLS Wage Schedule #2026-PTWN-14'
          },
          {
            id: 'req-103',
            code: 'REQ-03',
            title: 'Winter Work Window & Ferry Lane Clearance',
            category: 'Schedule',
            mandatory: true,
            description:
              'Complete all pile extraction and driving between Feb 1 and Mar 28, 2027. Barge spuds must keep the main ferry approach lane clear outside approved slack-tide windows.',
            docRef: 'Harbor Operations Plan §4.2'
          },
          {
            id: 'req-104',
            code: 'REQ-04',
            title: 'Itemized Unit Pricing & Barge Mobilization Breakdown',
            category: 'Pricing',
            mandatory: true,
            description:
              'Provide separate lump-sum mobilization/demobilization pricing and per-piling unit pricing including off-site disposal of creosote-treated stubs.',
            docRef: 'Bid Form Schedule A'
          }
        ],
        participations: [
          {
            vendorId: 'v-cape-marine',
            status: 'interested',
            note: 'Available for winter barge mobilization; 3 team members subscribed.',
            invitedAt: '2026-12-01T15:10:00Z',
            respondedAt: '2026-12-02T14:22:00Z',
            updatedByUserId: 'u-elena'
          },
          {
            vendorId: 'v-outer-cape',
            status: 'interested',
            note: 'Reviewed Spec Section 31 62 19; planning bid submission.',
            invitedAt: '2026-12-01T15:10:00Z',
            respondedAt: '2026-12-03T09:45:00Z',
            updatedByUserId: 'u-mark'
          },
          {
            vendorId: 'v-baystate',
            status: 'interested',
            note: 'Interested as prime marine contractor.',
            invitedAt: '2026-12-01T15:10:00Z',
            respondedAt: '2026-12-04T11:25:00Z',
            updatedByUserId: 'u-hannah'
          },
          {
            vendorId: 'v-plymouth',
            status: 'invited',
            note: '',
            invitedAt: '2026-12-05T16:00:00Z',
            respondedAt: null,
            updatedByUserId: null
          }
        ],
        questions: [
          {
            id: 'q-101',
            number: 'Q-01',
            userId: 'u-elena',
            vendorId: 'v-cape-marine',
            questionText:
              'Will the Town provide an upland staging laydown area on MacMillan Pier for the replacement timber pilings, or must all materials remain barge-stored?',
            askedAt: '2026-12-03T15:12:00Z',
            answerText:
              'The Town will designate a 20 ft × 60 ft laydown zone near the north apron for up to 7 days prior to driving. Overnight crane parking on the pier deck is not permitted due to load limits.',
            answeredBy: MANAGER_EMAIL,
            answeredAt: '2026-12-04T10:30:00Z'
          },
          {
            id: 'q-102',
            number: 'Q-02',
            userId: 'u-hannah',
            vendorId: 'v-baystate',
            questionText:
              'Are creosote-treated existing pile stubs required to be disposed of at a licensed hazardous waste facility outside Barnstable County?',
            askedAt: '2026-12-05T13:40:00Z',
            answerText:
              'Yes. All extracted creosote stubs must be manifested and transported to a MADEP-licensed thermal or lined disposal facility. Copies of disposal manifests are required prior to final retainage release.',
            answeredBy: MANAGER_EMAIL,
            answeredAt: '2026-12-06T09:15:00Z'
          },
          {
            id: 'q-103',
            number: 'Q-03',
            userId: 'u-mark',
            vendorId: 'v-outer-cape',
            questionText:
              'Can galvanized steel pipe pilings with epoxy marine coating be proposed as an alternate to CCA timber pilings if lead times exceed 4 weeks?',
            askedAt: '2026-12-10T18:20:00Z',
            answerText: null,
            answeredBy: null,
            answeredAt: null
          }
        ],
        announcements: [
          {
            id: 'ann-101',
            number: 'Addendum #1',
            subject: 'Pre-Bid Site Walk Date & Low-Tide Inspection Window',
            body: 'An optional pre-bid pier and float walk is scheduled for Tuesday, Dec 22, 2026 at 10:00 AM EST (coinciding with morning low tide at MacMillan Pier). Meet outside the Harbormaster Office.',
            recipientScope: 'interested_and_invited',
            vendorIds: ['v-cape-marine', 'v-outer-cape', 'v-baystate', 'v-plymouth'],
            recipients: [
              'elena@capemarine.com',
              'dispatch@capemarine.com',
              'rvance.marine@gmail.com',
              'm.sullivan@outercapepile.com',
              'bids@baystatewaterfront.com',
              'pm@baystatewaterfront.com',
              'estimating@plymouthdredge.com'
            ],
            sentBy: MANAGER_EMAIL,
            sentAt: '2026-12-06T14:00:00Z'
          },
          {
            id: 'ann-102',
            number: 'Addendum #2',
            subject: 'Clarified HDPE Wear Sleeve Wall Thickness (REQ-01)',
            body: 'Under REQ-01, the minimum wall thickness for UV-stabilized HDPE tidal wear sleeves is updated from 0.375 in to 0.500 in (black marine-grade PE 4710). Hardware fasteners must be 316 stainless steel.',
            recipientScope: 'interested',
            vendorIds: ['v-cape-marine', 'v-outer-cape', 'v-baystate'],
            recipients: [
              'elena@capemarine.com',
              'dispatch@capemarine.com',
              'rvance.marine@gmail.com',
              'm.sullivan@outercapepile.com',
              'bids@baystatewaterfront.com',
              'pm@baystatewaterfront.com'
            ],
            sentBy: MANAGER_EMAIL,
            sentAt: '2026-12-09T16:45:00Z'
          }
        ]
      },
      {
        id: 'bid-ptwn-2026-019',
        refCode: 'PTWN-2026-019',
        title: 'Harbormaster Patrol Vessel Twin Outboard Repower',
        summary:
          'Supply, rig, and sea-trial twin 250HP four-stroke commercial outboard engines on the 29 ft Harbormaster patrol craft, including digital helm controls.',
        status: 'open',
        qaCutoffAt: '2027-01-20T17:00:00Z',
        dueAt: '2027-01-29T14:00:00Z',
        createdAt: '2026-12-04T11:00:00Z',
        requirements: [
          {
            id: 'req-201',
            code: 'REQ-01',
            title: 'Twin 250HP Commercial Four-Stroke Outboards',
            category: 'Technical',
            mandatory: true,
            description:
              'Supply two matched counter-rotating 250HP four-stroke outboards (25 in shaft), stainless steel propellers tuned for patrol load, and NMEA 2000 engine gateway.',
            docRef: 'Patrol Craft Spec Sheet'
          },
          {
            id: 'req-202',
            code: 'REQ-02',
            title: 'Hydraulic Steering, Digital Helm & Sea Trial',
            category: 'Technical',
            mandatory: true,
            description:
              'Remove existing engines, inspect transom bracket, install dual-binnacle digital shift/throttle controls, and complete a 2-hour Provincetown Harbor sea trial with Harbormaster staff.',
            docRef: ''
          },
          {
            id: 'req-203',
            code: 'REQ-03',
            title: 'Commercial Warranty & Cape Cod Service Turnaround',
            category: 'Compliance',
            mandatory: true,
            description:
              'Include minimum 3-year commercial government warranty and commit to 48-hour emergency diagnostic response within Barnstable County during May–October.',
            docRef: ''
          }
        ],
        participations: [
          {
            vendorId: 'v-wellfleet',
            status: 'interested',
            note: 'Certified Yamaha & Mercury commercial dealer; haul-out slot available Jan/Feb.',
            invitedAt: '2026-12-04T11:15:00Z',
            respondedAt: '2026-12-06T16:12:00Z',
            updatedByUserId: 'u-dan'
          },
          {
            vendorId: 'v-cape-marine',
            status: 'invited',
            note: '',
            invitedAt: '2026-12-08T09:30:00Z',
            respondedAt: null,
            updatedByUserId: null
          }
        ],
        questions: [
          {
            id: 'q-201',
            number: 'Q-01',
            userId: 'u-dan',
            vendorId: 'v-wellfleet',
            questionText:
              'Will the Town haul and deliver the patrol vessel to the awarded vendor yard, or should haul/transport be included in the bid?',
            askedAt: '2026-12-07T14:05:00Z',
            answerText:
              'Harbormaster staff can bring the vessel by water to any Cape Cod ramp/travel-lift within 25 nautical miles, or vendors may include enclosed trailer haul from Provincetown Marina.',
            answeredBy: MANAGER_EMAIL,
            answeredAt: '2026-12-08T11:00:00Z'
          }
        ],
        announcements: [
          {
            id: 'ann-201',
            number: 'Addendum #1',
            subject: 'Existing Transom Bolt Pattern & Fuel Water Separator Spec',
            body: 'Transom uses standard BIA 4-bolt dual mounting centers (28.5 in spacing). Vendors must replace dual Racor fuel-water separators as part of rigging.',
            recipientScope: 'interested_and_invited',
            vendorIds: ['v-wellfleet', 'v-cape-marine'],
            recipients: [
              'service@wellfleetmarine.com',
              'elena@capemarine.com',
              'dispatch@capemarine.com',
              'rvance.marine@gmail.com'
            ],
            sentBy: MANAGER_EMAIL,
            sentAt: '2026-12-09T10:15:00Z'
          }
        ]
      },
      {
        id: 'bid-ptwn-2026-008',
        refCode: 'PTWN-2026-008',
        title: 'Commercial Wharf Shore Power Pedestal Upgrade',
        summary:
          'Replace 8 corroded 50A/100A dockside power pedestals along the commercial fishing berth with marine-grade stainless enclosures and GFCI monitoring.',
        status: 'closed',
        qaCutoffAt: '2026-11-26T17:00:00Z',
        dueAt: '2026-12-04T14:00:00Z',
        createdAt: '2026-11-12T10:00:00Z',
        requirements: [
          {
            id: 'req-301',
            code: 'REQ-01',
            title: '316L Stainless Marine Power Pedestals (NEC Art. 555)',
            category: 'Technical',
            mandatory: true,
            description:
              'Supply 8 UL-listed marine power pedestals rated for 100A/50A shore power with integrated ELCI ground-fault protection per NEC Article 555.',
            docRef: 'NEC 555.35'
          },
          {
            id: 'req-302',
            code: 'REQ-02',
            title: 'MA Master Electrician Licensing & Inspection',
            category: 'Compliance',
            mandatory: true,
            description:
              'All wiring terminations and breaker panel tie-ins must be performed by a Massachusetts licensed electrician with Town Wiring Inspector sign-off.',
            docRef: ''
          },
          {
            id: 'req-303',
            code: 'REQ-03',
            title: 'Phased Cutover for Active Commercial Fleet',
            category: 'Schedule',
            mandatory: true,
            description: 'Keep at least 6 of 8 pedestals energized at all times during replacement.',
            docRef: ''
          }
        ],
        participations: [
          {
            vendorId: 'v-seacoast',
            status: 'interested',
            note: 'Submitted sealed bid prior to Dec 4 deadline.',
            invitedAt: '2026-11-12T10:15:00Z',
            respondedAt: '2026-11-19T13:35:00Z',
            updatedByUserId: 'u-tom'
          },
          {
            vendorId: 'v-cape-marine',
            status: 'interested',
            note: 'Subcontracting electrical scope with local master electrician.',
            invitedAt: '2026-11-14T09:00:00Z',
            respondedAt: '2026-11-20T15:00:00Z',
            updatedByUserId: 'u-elena'
          }
        ],
        questions: [
          {
            id: 'q-301',
            number: 'Q-01',
            userId: 'u-tom',
            vendorId: 'v-seacoast',
            questionText: 'Are existing sub-feed conductors beneath the timber deck copper or aluminum?',
            askedAt: '2026-11-20T11:00:00Z',
            answerText: 'Existing sub-feeds are 4/0 copper THWN-2 in PVC Schedule 80 conduit.',
            answeredBy: MANAGER_EMAIL,
            answeredAt: '2026-11-21T09:00:00Z'
          }
        ],
        announcements: [
          {
            id: 'ann-301',
            number: 'Addendum #1',
            subject: 'Submission Window Closed — Bid Tabulation Under Review',
            body: 'Thank you to all participating vendors. Sealed proposals for PTWN-2026-008 have been received and are under evaluation by the Harbor Committee.',
            recipientScope: 'interested',
            vendorIds: ['v-seacoast', 'v-cape-marine'],
            recipients: [
              'info@seacoastelectricma.com',
              'elena@capemarine.com',
              'dispatch@capemarine.com',
              'rvance.marine@gmail.com'
            ],
            sentBy: MANAGER_EMAIL,
            sentAt: '2026-12-04T15:00:00Z'
          }
        ]
      }
    ],
    inbox: [
      {
        id: 'mail-seed-1',
        kind: 'announcement',
        bidId: 'bid-ptwn-2026-014',
        bidRef: 'PTWN-2026-014',
        bidTitle: 'MacMillan Pier Floating Dock Piling Replacement',
        addendumNumber: 'Addendum #2',
        vendorCount: 3,
        from: 'Town of Provincetown Bid Manager <bids@provincetown-ma.gov>',
        to: [
          'elena@capemarine.com',
          'dispatch@capemarine.com',
          'rvance.marine@gmail.com',
          'm.sullivan@outercapepile.com',
          'bids@baystatewaterfront.com',
          'pm@baystatewaterfront.com'
        ],
        subject: '[PTWN-2026-014] Addendum #2 — Clarified HDPE Wear Sleeve Wall Thickness (REQ-01)',
        body: 'Under REQ-01, the minimum wall thickness for UV-stabilized HDPE tidal wear sleeves is updated from 0.375 in to 0.500 in (black marine-grade PE 4710). Hardware fasteners must be 316 stainless steel.',
        sentAt: '2026-12-09T16:45:00Z',
        read: true
      },
      {
        id: 'mail-seed-2',
        kind: 'invite',
        bidId: 'bid-ptwn-2026-019',
        bidRef: 'PTWN-2026-019',
        bidTitle: 'Harbormaster Patrol Vessel Twin Outboard Repower',
        vendorCount: 1,
        from: 'Town of Provincetown Bid Manager <bids@provincetown-ma.gov>',
        to: ['elena@capemarine.com', 'dispatch@capemarine.com', 'rvance.marine@gmail.com'],
        subject: '[PTWN-2026-019] Invitation to Bid: Harbormaster Patrol Vessel Twin Outboard Repower',
        body: 'Cape Marine & Pile Co. has been invited by the Town of Provincetown Harbormaster Office to review requirements and indicate interest in PTWN-2026-019.\n\nAny associated team member can sign in via magic code to confirm participation, view Q&A, and receive official addenda.',
        sentAt: '2026-12-08T09:30:00Z',
        read: false
      }
    ]
  };
}

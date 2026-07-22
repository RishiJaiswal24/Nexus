export type CommissioningTestStatus = "Pending" | "Pass" | "Fail" | "Retest";

export type CommissioningCategory =
  | "Pathways & Spaces"
  | "Grounding & Bonding"
  | "Structured Cabling"
  | "Electrical / Power"
  | "Mechanical / Cooling"
  | "Fire Detection & Suppression"
  | "Integrated Systems Test";

export const commissioningCategories: CommissioningCategory[] = [
  "Pathways & Spaces",
  "Grounding & Bonding",
  "Structured Cabling",
  "Electrical / Power",
  "Mechanical / Cooling",
  "Fire Detection & Suppression",
  "Integrated Systems Test",
];

/** A single Integrated System Test item on the commissioning checklist. */
export interface CommissioningTestItem {
  id: string;
  category: CommissioningCategory;
  title: string;
  /** The governing standard/section this test item is drawn from. Representative, not a verbatim clause quote. */
  standardRef: string;
  description: string;
  acceptanceCriteria: string;
  status: CommissioningTestStatus;
  /** How many times this item has been retested after an initial fail. */
  retestCount: number;
  testedBy?: string;
  testedDateIso?: string;
  notes?: string;
  /** Links this test into the Project -> Subsystem -> Equipment tree — see
   * project-data.ts EquipmentNode and the standardEquipmentTree below.
   * A test with neither is cross-system (e.g. the full integrated test). */
  equipmentId?: string;
  subsystemId?: string;
  /** Set automatically by the cross-module event bus (see
   * server/event-handlers.ts) when a delayed shipment or a raised NCR
   * affects this test's equipment/discipline. Cleared when the underlying
   * cause resolves. Independent of `status`, which stays user-driven. */
  blockedReason?: string;
}

// The standard subsystem/equipment breakdown this checklist's tests are
// tagged against. Seeded per-project with these exact ids (see
// commissioning-store.ts seedIfEmpty) so CX-### items can reference them
// directly instead of a generic "category" bucket.
export const standardEquipmentTree: Array<{
  id: string;
  parentId?: string;
  tag: string;
  name: string;
  kind: "Subsystem" | "Equipment";
  area?: string;
}> = [
  { id: "sub-electrical", tag: "SUB-ELEC", name: "Electrical Yard", kind: "Subsystem", area: "Electrical Yard" },
  { id: "eq-ups-1", parentId: "sub-electrical", tag: "UPS-1", name: "UPS-1", kind: "Equipment" },
  { id: "eq-generator-1", parentId: "sub-electrical", tag: "GEN-1", name: "Generator-1", kind: "Equipment" },
  { id: "eq-ats-1", parentId: "sub-electrical", tag: "ATS-1", name: "ATS-1", kind: "Equipment" },
  { id: "eq-pdu-1", parentId: "sub-electrical", tag: "PDU-1", name: "PDU-1 / RPP-1", kind: "Equipment" },
  { id: "eq-battery-1", parentId: "sub-electrical", tag: "BATT-1", name: "UPS Battery String 1", kind: "Equipment" },

  { id: "sub-central-plant", tag: "SUB-PLANT", name: "Central Plant", kind: "Subsystem", area: "Central Plant" },
  { id: "eq-chiller-1", parentId: "sub-central-plant", tag: "CH-1", name: "Chiller-1", kind: "Equipment" },
  { id: "eq-crah-1", parentId: "sub-central-plant", tag: "CRAH-1", name: "CRAH-1", kind: "Equipment" },

  { id: "sub-white-space", tag: "SUB-WS", name: "White Space", kind: "Subsystem", area: "White Space A" },
  { id: "eq-raised-floor", parentId: "sub-white-space", tag: "RF-1", name: "Raised Floor System", kind: "Equipment" },
  { id: "eq-pathways", parentId: "sub-white-space", tag: "PATH-1", name: "Cable Pathways", kind: "Equipment" },
  { id: "eq-containment", parentId: "sub-white-space", tag: "CONT-1", name: "Aisle Containment", kind: "Equipment" },
  { id: "eq-srg", parentId: "sub-white-space", tag: "SRG-1", name: "Signal Reference Grid", kind: "Equipment" },
  { id: "eq-tbb", parentId: "sub-white-space", tag: "TBB-1", name: "Telecom Bonding Backbone", kind: "Equipment" },
  { id: "eq-fiber-backbone", parentId: "sub-white-space", tag: "FIB-1", name: "Fiber Backbone", kind: "Equipment" },
  { id: "eq-copper-backbone", parentId: "sub-white-space", tag: "CU-1", name: "Copper Backbone", kind: "Equipment" },
  { id: "eq-bms", parentId: "sub-white-space", tag: "BMS-1", name: "BMS / DCIM", kind: "Equipment" },

  { id: "sub-fire-life-safety", tag: "SUB-FLS", name: "Fire & Life Safety", kind: "Subsystem", area: "White Space A" },
  { id: "eq-vesda-1", parentId: "sub-fire-life-safety", tag: "VESDA-1", name: "VESDA-1", kind: "Equipment" },
  { id: "eq-suppression-1", parentId: "sub-fire-life-safety", tag: "SUPP-1", name: "Clean Agent Suppression", kind: "Equipment" },
];

/**
 * Minimum-viable hardcoded checklist covering the standard Integrated
 * System Testing (IST) scope for a Tier III/IV-class data center, drawn
 * from TIA-942-B, BICSI-002-2019, and the electrical/fire/mechanical
 * commissioning standards those documents reference (NETA ATS, NFPA 110,
 * NFPA 72, NFPA 2001, IEEE 450, ASHRAE TC9.9). This is deterministic
 * checklist + status data — no AI involved in generating it.
 */
export const commissioningChecklist: CommissioningTestItem[] = [
  {
    id: "CX-001",
    category: "Pathways & Spaces",
    title: "Raised floor / structural loading verification",
    standardRef: "TIA-942-B Annex G",
    description: "Verify raised-access-floor and structural loading meets the design live/point-load rating throughout the white space.",
    acceptanceCriteria: "Measured deflection and point-load capacity meet or exceed the structural design rating with no visible panel or pedestal distress.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-raised-floor",
    subsystemId: "sub-white-space",
  },
  {
    id: "CX-002",
    category: "Pathways & Spaces",
    title: "Cable pathway fill ratio check",
    standardRef: "BICSI 002, Ch. 6",
    description: "Confirm cable tray and conduit fill does not exceed the design fill ratio and maintains bend-radius clearance.",
    acceptanceCriteria: "Fill ratio at or below 50% of tray cross-section on all measured runs; no bend-radius violations observed.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-pathways",
    subsystemId: "sub-white-space",
  },
  {
    id: "CX-003",
    category: "Pathways & Spaces",
    title: "Hot aisle / cold aisle containment integrity",
    standardRef: "TIA-942-B Annex G",
    description: "Inspect containment panels, end-caps, and brush strips for air-leakage paths between hot and cold aisles.",
    acceptanceCriteria: "No visible light or measurable bypass airflow at containment seams; end-of-row doors seal fully.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-containment",
    subsystemId: "sub-white-space",
  },
  {
    id: "CX-004",
    category: "Grounding & Bonding",
    title: "Signal Reference Grid (SRG) continuity test",
    standardRef: "TIA-942-B / J-STD-607-B",
    description: "Test point-to-point continuity of the signal reference grid across the white space.",
    acceptanceCriteria: "Resistance between any two SRG points \u2264 the design threshold; no open connections.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-srg",
    subsystemId: "sub-white-space",
  },
  {
    id: "CX-005",
    category: "Grounding & Bonding",
    title: "Telecommunications Bonding Backbone (TBB) resistance test",
    standardRef: "J-STD-607-B",
    description: "Measure resistance of the TBB conductor from the telecom main grounding busbar (TMGB) to each telecom grounding busbar (TGB).",
    acceptanceCriteria: "Measured resistance within manufacturer/design tolerance; bonding conductor sized per J-STD-607-B.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-tbb",
    subsystemId: "sub-white-space",
  },
  {
    id: "CX-006",
    category: "Grounding & Bonding",
    title: "Equipment rack bonding verification",
    standardRef: "BICSI 002, Ch. 9",
    description: "Verify every rack and cabinet is bonded to the SRG/TBB with a labeled bonding conductor.",
    acceptanceCriteria: "100% of racks show a continuous, labeled bond with resistance within design tolerance.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-srg",
    subsystemId: "sub-white-space",
  },
  {
    id: "CX-007",
    category: "Structured Cabling",
    title: "Fiber backbone insertion loss test",
    standardRef: "TIA-568.3-D",
    description: "Certify backbone fiber links with an OLTS/OTDR test at the specified wavelengths.",
    acceptanceCriteria: "Insertion loss on every link at or below the calculated link-loss budget; no fails on the certification report.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-fiber-backbone",
    subsystemId: "sub-white-space",
  },
  {
    id: "CX-008",
    category: "Structured Cabling",
    title: "Copper backbone / permanent link certification",
    standardRef: "TIA-568.2-D",
    description: "Certify Cat6A (or better) permanent links against the applicable performance category.",
    acceptanceCriteria: "All links pass the full autotest parameter set for the specified category with no marginal results.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-copper-backbone",
    subsystemId: "sub-white-space",
  },
  {
    id: "CX-009",
    category: "Structured Cabling",
    title: "Cable labeling & documentation audit",
    standardRef: "TIA-606-C",
    description: "Field-verify that cable, panel, and pathway labeling matches the as-built documentation set.",
    acceptanceCriteria: "Sample audit of labeled elements shows 100% agreement with as-built records.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-pathways",
    subsystemId: "sub-white-space",
  },
  {
    id: "CX-010",
    category: "Electrical / Power",
    title: "UPS load bank test",
    standardRef: "BICSI 002, Ch. 8 / NETA ATS",
    description: "Load-bank test each UPS module to rated capacity, including a simulated utility loss.",
    acceptanceCriteria: "UPS assumes full IT load within the design ride-through window with output voltage/frequency in spec.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-ups-1",
    subsystemId: "sub-electrical",
  },
  {
    id: "CX-011",
    category: "Electrical / Power",
    title: "Generator load transfer test",
    standardRef: "NFPA 110",
    description: "Simulate utility failure and verify generator start, transfer, and stable operation under load.",
    acceptanceCriteria: "Generator reaches rated frequency/voltage and assumes load within NFPA 110 EPSS time requirements for the system's level.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-generator-1",
    subsystemId: "sub-electrical",
  },
  {
    id: "CX-012",
    category: "Electrical / Power",
    title: "ATS transfer sequence verification",
    standardRef: "NETA ATS",
    description: "Verify automatic transfer switch sequencing between normal and emergency sources, including re-transfer.",
    acceptanceCriteria: "Transfer and re-transfer occur within the design time window with no interruption to downstream critical load.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-ats-1",
    subsystemId: "sub-electrical",
  },
  {
    id: "CX-013",
    category: "Electrical / Power",
    title: "PDU / RPP circuit breaker coordination check",
    standardRef: "NETA ATS",
    description: "Verify selective coordination between upstream and downstream overcurrent devices on the critical power path.",
    acceptanceCriteria: "Coordination study confirms no unintended upstream trips for a downstream fault at any tested point.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-pdu-1",
    subsystemId: "sub-electrical",
  },
  {
    id: "CX-014",
    category: "Electrical / Power",
    title: "Battery string capacity / discharge test",
    standardRef: "IEEE 450",
    description: "Discharge-test each UPS battery string and compare capacity against nameplate rating.",
    acceptanceCriteria: "Measured capacity \u2265 the design minimum percentage of nameplate rating for a string in acceptable condition.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-battery-1",
    subsystemId: "sub-electrical",
  },
  {
    id: "CX-015",
    category: "Mechanical / Cooling",
    title: "CRAC/CRAH N+1 redundancy failover test",
    standardRef: "TIA-942-B Tier requirement",
    description: "Fail a single cooling unit under full load and confirm redundant capacity maintains setpoint.",
    acceptanceCriteria: "Room temperature stays within the design envelope through the failover with no alarm escalation.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-crah-1",
    subsystemId: "sub-central-plant",
  },
  {
    id: "CX-016",
    category: "Mechanical / Cooling",
    title: "Chilled water loop pressure test",
    standardRef: "BICSI 002, Ch. 7",
    description: "Hydrostatically pressure-test the chilled water loop and verify no leaks at joints/valves.",
    acceptanceCriteria: "Loop holds design test pressure for the specified duration with no measurable pressure drop.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-chiller-1",
    subsystemId: "sub-central-plant",
  },
  {
    id: "CX-017",
    category: "Mechanical / Cooling",
    title: "Temperature / humidity setpoint & airflow balancing",
    standardRef: "ASHRAE TC9.9",
    description: "Balance supply airflow and verify rack-inlet temperature/humidity against the ASHRAE recommended envelope.",
    acceptanceCriteria: "Measured rack-inlet readings fall within the ASHRAE recommended envelope at all sampled rack locations.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-crah-1",
    subsystemId: "sub-central-plant",
  },
  {
    id: "CX-018",
    category: "Fire Detection & Suppression",
    title: "Aspirating smoke detection (VESDA) sensitivity test",
    standardRef: "NFPA 72",
    description: "Verify aspirating smoke detection sensitivity and transport time against the design zones.",
    acceptanceCriteria: "Alarm/pre-alarm thresholds trip within the manufacturer's sensitivity range at all sampled sample points.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-vesda-1",
    subsystemId: "sub-fire-life-safety",
  },
  {
    id: "CX-019",
    category: "Fire Detection & Suppression",
    title: "Clean-agent suppression discharge test",
    standardRef: "NFPA 2001",
    description: "Functionally test the clean-agent release sequence (door-fan integrity + simulated/enclosure discharge as applicable).",
    acceptanceCriteria: "Enclosure integrity (door-fan) test meets the retention-time requirement and release sequence operates per design.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-suppression-1",
    subsystemId: "sub-fire-life-safety",
  },
  {
    id: "CX-020",
    category: "Integrated Systems Test",
    title: "Full-load integrated systems test (simulated utility failure)",
    standardRef: "BICSI 002, Ch. 12 (IST)",
    description: "Run the complete IST scenario: full IT load, simulated utility loss, generator start/transfer, and cooling failover, observed end to end.",
    acceptanceCriteria: "All electrical and mechanical systems perform per design with no unplanned load loss for the full test duration.",
    status: "Pending",
    retestCount: 0,
  },
  {
    id: "CX-021",
    category: "Integrated Systems Test",
    title: "BMS / DCIM alarm point-to-point verification",
    standardRef: "BICSI 002, Ch. 12 (IST)",
    description: "Trip each monitored point (temperature, power, water, access) and confirm it alarms correctly in the BMS/DCIM.",
    acceptanceCriteria: "100% of sampled points alarm at the correct severity within the design notification time.",
    status: "Pending",
    retestCount: 0,
    equipmentId: "eq-bms",
    subsystemId: "sub-white-space",
  },
];

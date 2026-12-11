import mongoose, { Schema, Document } from "mongoose";

export interface ISport extends Document {
  id: string;
  name: string;
  active: boolean;
  positions: Array<{ id: string; label: string; eventType?: string; primaryMetric?: string }>;
  schemaVersion: string;
}

const SportSchema = new Schema<ISport>(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    active: { type: Boolean, default: true },
    positions: { type: Schema.Types.Mixed, default: [] },
    schemaVersion: { type: String, default: "1.0.0" },
  },
  { timestamps: true, collection: "sports" }
);

export const SportModel = mongoose.model<ISport>("Sport", SportSchema);

export interface ISportMetricDefinition extends Document {
  sportId: string;
  schemaVersion: string;
  key: string;
  label: string;
  dataType: string;
  unit: string;
  min?: number;
  max?: number;
  direction: string;
  applicablePositions: string[];
  required: boolean;
  derived: boolean;
  category: string;
  weight: number;
  definition: string;
}

const SportMetricDefinitionSchema = new Schema<ISportMetricDefinition>(
  {
    sportId: { type: String, required: true, index: true },
    schemaVersion: { type: String, required: true },
    key: { type: String, required: true },
    label: { type: String, required: true },
    dataType: { type: String, required: true },
    unit: { type: String, default: "" },
    min: { type: Number },
    max: { type: Number },
    direction: { type: String, required: true },
    applicablePositions: { type: [String], default: ["all"] },
    required: { type: Boolean, default: false },
    derived: { type: Boolean, default: false },
    category: { type: String, default: "primary" },
    weight: { type: Number, default: 0 },
    definition: { type: String, default: "" },
  },
  { timestamps: true, collection: "sport_metric_definitions" }
);

SportMetricDefinitionSchema.index({ sportId: 1, key: 1, schemaVersion: 1 }, { unique: true });

export const SportMetricDefinitionModel = mongoose.model<ISportMetricDefinition>(
  "SportMetricDefinition",
  SportMetricDefinitionSchema
);

export interface IBenchmarkVersion extends Document {
  version: string;
  sportId: string;
  positionOrEvent: string;
  metricKey: string;
  lower: number;
  upper: number;
  direction: string;
  source: string;
  categoryLabel: string;
  isDemonstration: boolean;
  effectiveDate: Date;
}

const BenchmarkVersionSchema = new Schema<IBenchmarkVersion>(
  {
    version: { type: String, required: true, index: true },
    sportId: { type: String, required: true, index: true },
    positionOrEvent: { type: String, required: true },
    metricKey: { type: String, required: true },
    lower: { type: Number, required: true },
    upper: { type: Number, required: true },
    direction: { type: String, required: true },
    source: { type: String, required: true },
    categoryLabel: { type: String, default: "Open Adult" },
    isDemonstration: { type: Boolean, default: true },
    effectiveDate: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "benchmark_versions" }
);

export const BenchmarkVersionModel = mongoose.model<IBenchmarkVersion>(
  "BenchmarkVersion",
  BenchmarkVersionSchema
);

export interface IScoringConfiguration extends Document {
  formulaVersion: string;
  minConsistencyObs: number;
  minImprovementObsPerPeriod: number;
  minMetricsCoverageRatio: number;
  talentDiscoveryWeights: {
    performance: number;
    improvement: number;
    consistency: number;
  };
  active: boolean;
}

const ScoringConfigurationSchema = new Schema<IScoringConfiguration>(
  {
    formulaVersion: { type: String, required: true, unique: true },
    minConsistencyObs: { type: Number, default: 5 },
    minImprovementObsPerPeriod: { type: Number, default: 3 },
    minMetricsCoverageRatio: { type: Number, default: 0.5 },
    talentDiscoveryWeights: {
      performance: { type: Number, default: 0.5 },
      improvement: { type: Number, default: 0.3 },
      consistency: { type: Number, default: 0.2 },
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "scoring_configurations" }
);

export const ScoringConfigurationModel = mongoose.model<IScoringConfiguration>(
  "ScoringConfiguration",
  ScoringConfigurationSchema
);

export interface IModelRegistry extends Document {
  modelVersion: string;
  modelType: string;
  isSynthetic: boolean;
  validationMetrics: Record<string, unknown>;
  intendedUse: string;
  limitations: string[];
  active: boolean;
  trainedAt: Date;
}

const ModelRegistrySchema = new Schema<IModelRegistry>(
  {
    modelVersion: { type: String, required: true, unique: true },
    modelType: { type: String, required: true },
    isSynthetic: { type: Boolean, default: true },
    validationMetrics: { type: Schema.Types.Mixed, default: {} },
    intendedUse: { type: String, default: "" },
    limitations: { type: [String], default: [] },
    active: { type: Boolean, default: true },
    trainedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "model_registry" }
);

export const ModelRegistryModel = mongoose.model<IModelRegistry>(
  "ModelRegistry",
  ModelRegistrySchema
);

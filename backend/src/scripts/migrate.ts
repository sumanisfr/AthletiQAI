import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { logger } from "../config/logger.js";
import { sharedConstants, sportSchemas } from "../config/schemas.js";
import {
  BenchmarkVersionModel,
  ScoringConfigurationModel,
  SportMetricDefinitionModel,
  SportModel,
} from "../models/SportsAndScoring.js";

export async function runMigrations(): Promise<void> {
  await connectDatabase();

  // Upsert sports & metric definitions from shared/sport-schemas.json
  for (const [sportId, sportCfg] of Object.entries(
    sportSchemas.sports as Record<string, Record<string, unknown>>
  )) {
    await SportModel.findOneAndUpdate(
      { id: sportId },
      {
        id: sportId,
        name: sportCfg.name,
        active: true,
        positions: sportCfg.positions,
        schemaVersion: sportSchemas.schemaVersion,
      },
      { upsert: true, new: true }
    );

    const metrics = sportCfg.metrics as Array<Record<string, unknown>>;
    for (const m of metrics) {
      await SportMetricDefinitionModel.findOneAndUpdate(
        { sportId, key: m.key, schemaVersion: sportSchemas.schemaVersion },
        {
          sportId,
          schemaVersion: sportSchemas.schemaVersion,
          key: m.key,
          label: m.label,
          dataType: m.dataType,
          unit: m.unit ?? "",
          min: typeof m.min === "number" ? m.min : undefined,
          max: typeof m.max === "number" ? m.max : undefined,
          direction: m.direction,
          applicablePositions: m.applicablePositions ?? ["all"],
          required: Boolean(m.required),
          derived: Boolean(m.derived),
          category: m.category ?? "primary",
          weight: Number(m.weight ?? 0),
          definition: String(m.definition ?? ""),
        },
        { upsert: true }
      );
    }

    if (sportId === "athletics" && sportCfg.eventBenchmarks) {
      for (const [ev, bm] of Object.entries(
        sportCfg.eventBenchmarks as Record<string, Record<string, unknown>>
      )) {
        await BenchmarkVersionModel.findOneAndUpdate(
          {
            version: sportSchemas.benchmarkVersion,
            sportId,
            positionOrEvent: ev,
            metricKey: bm.metric,
          },
          {
            version: sportSchemas.benchmarkVersion,
            sportId,
            positionOrEvent: ev,
            metricKey: bm.metric,
            lower: bm.lower,
            upper: bm.upper,
            direction: bm.direction,
            source: "AthletiQ Demo Athletics Event Benchmark v1",
            isDemonstration: true,
          },
          { upsert: true }
        );
      }
    }
  }

  await ScoringConfigurationModel.findOneAndUpdate(
    { formulaVersion: sharedConstants.scoringConfig.formulaVersion },
    {
      ...sharedConstants.scoringConfig,
      active: true,
    },
    { upsert: true }
  );

  logger.info("Schema migrations and sport configurations synchronized");
}

if (process.argv[1]?.includes("migrate")) {
  runMigrations()
    .then(() => disconnectDatabase())
    .catch((err) => {
      logger.error({ err }, "Migration failed");
      process.exit(1);
    });
}

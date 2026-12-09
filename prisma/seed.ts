import { ensureSeeded } from "../src/lib/db-seed";

async function main() {
  await ensureSeeded("coastal-cyclone");
  console.log("AEGIS-FLOW database seeded successfully.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });

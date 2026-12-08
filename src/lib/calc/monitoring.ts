
export type StockCondition = "AMAN" | "WASPADA" | "KRITIS";

export interface MonitoringInput {
  stockQty: number;

  // Forecast pada bulan yang sedang dianalisis
  forecastMonthlyQty: number;

  // Realisasi pada bulan yang sedang dianalisis
  actualThisMonthQty: number;

  // Total realisasi historis, misalnya 6 bulan terakhir
  actualHistoryQty: number;

  // Jumlah hari kalender dalam periode historis
  actualHistoryDays: number;

  // Bulan forecast, contoh: "2026-12-01"
  forecastMonth: string | Date;

  // Tanggal acuan perhitungan (opsional)
  asOfDate?: Date;
}

export interface MonitoringResult {
  safetyStock: number;
  remainingForecast: number;
  requiredStock: number;

  forecastPerDay: number;
  actualAveragePerDay: number;
  dailyRate: number;

  daysUntilEmpty: number | null;
  estimatedEmptyDate: Date | null;

  shortagePercent: number;
  condition: StockCondition;
}

function getDaysInMonth(month: string | Date): number {
  const date =
    month instanceof Date
      ? month
      : new Date(`${month.slice(0, 7)}-01T00:00:00`);

  return new Date(
    date.getFullYear(),
    date.getMonth() + 1,
    0
  ).getDate();
}

export function calculateMonitoring(
  input: MonitoringInput
): MonitoringResult {
  const {
    stockQty,
    forecastMonthlyQty,
    actualThisMonthQty,
    actualHistoryQty,
    actualHistoryDays,
    forecastMonth,
    asOfDate = new Date(),
  } = input;

  // 1. Safety Stock = Forecast per bulan / 2
  const safetyStock = forecastMonthlyQty / 2;

  // 2. Sisa Forecast = Forecast - Realisasi
  const remainingForecast =
    forecastMonthlyQty - actualThisMonthQty;

  // 3. Kebutuhan stok = Safety Stock + Sisa Forecast
  const requiredStock = Math.max(
    0,
    safetyStock + remainingForecast
  );

  // 4. Forecast per hari
  const daysInMonth = getDaysInMonth(forecastMonth);

  const forecastPerDay =
    daysInMonth > 0
      ? forecastMonthlyQty / daysInMonth
      : 0;

  // 5. Rata-rata realisasi per hari
  const actualAveragePerDay =
    actualHistoryDays > 0
      ? actualHistoryQty / actualHistoryDays
      : 0;

  // 6. Laju per hari = nilai terbesar
  const dailyRate = Math.max(
    forecastPerDay,
    actualAveragePerDay
  );

  // 7. Estimasi hari sampai stok habis
  const safeStockQty = Math.max(0, stockQty);

  const daysUntilEmpty =
    dailyRate > 0
      ? Math.ceil(safeStockQty / dailyRate)
      : null;

  // 8. Estimasi tanggal stok habis
  let estimatedEmptyDate: Date | null = null;

  if (daysUntilEmpty !== null) {
    estimatedEmptyDate = new Date(asOfDate);

    estimatedEmptyDate.setDate(
      estimatedEmptyDate.getDate() + daysUntilEmpty
    );
  }

  // 9. Persentase kekurangan terhadap kebutuhan stok
  const shortagePercent =
    requiredStock > 0
      ? Math.max(
          0,
          ((requiredStock - stockQty) / requiredStock) * 100
        )
      : 0;

  // 10. Klasifikasi kondisi stok
  let condition: StockCondition;

  if (stockQty >= requiredStock) {
    condition = "AMAN";
  } else if (shortagePercent <= 5) {
    condition = "WASPADA";
  } else {
    condition = "KRITIS";
  }

  return {
    safetyStock,
    remainingForecast,
    requiredStock,
    forecastPerDay,
    actualAveragePerDay,
    dailyRate,
    daysUntilEmpty,
    estimatedEmptyDate,
    shortagePercent,
    condition,
  };
}

"use client";

import { useEffect, useRef } from "react";
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  Tooltip,
} from "chart.js";

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend
);

interface TrafficChartProps {
  labels: string[];
  todayArrivals: number[];
  semesterAvg: number[];
}

export default function TrafficChart({
  labels,
  todayArrivals,
  semesterAvg,
}: TrafficChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    if (chartRef.current) {
      chartRef.current.data.labels = labels;
      chartRef.current.data.datasets[0].data = todayArrivals;
      chartRef.current.data.datasets[1].data = semesterAvg;
      chartRef.current.update("none");
      return;
    }

    chartRef.current = new Chart(canvasRef.current, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Today's Arrivals",
            data: todayArrivals,
            backgroundColor: "#006633",
            borderRadius: 6,
            barPercentage: 0.72,
            categoryPercentage: 0.7,
          },
          {
            label: "Semester Avg",
            data: semesterAvg,
            backgroundColor: "#cbd5e1",
            borderRadius: 6,
            barPercentage: 0.72,
            categoryPercentage: 0.7,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: "bottom",
            labels: {
              usePointStyle: true,
              boxWidth: 8,
              font: { family: "Inter", size: 12, weight: 500 },
            },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            grid: { color: "#f1f5f9" },
            border: { display: false },
            ticks: { color: "#64748b", font: { size: 11 } },
          },
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { color: "#64748b", font: { size: 11 } },
          },
        },
      },
    });
  }, [labels, todayArrivals, semesterAvg]);

  useEffect(() => {
    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, []);

  return <canvas ref={canvasRef} />;
}

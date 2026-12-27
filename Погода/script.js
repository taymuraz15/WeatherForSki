const clock = document.querySelector("#clock");
const compareBtn = document.querySelector("#compareBtn");
const message = document.querySelector("#message");
const recommendation = document.querySelector("#recommendation");
const resultTable = document.querySelector("#resultTable");
const tableBody = document.querySelector("#tableBody");

const search1 = document.querySelector("#search1");
const search2 = document.querySelector("#search2");
const search3 = document.querySelector("#search3");

function updateClock() {
    clock.textContent = new Date().toLocaleString("ru-RU");
}
updateClock();
setInterval(updateClock, 1000);

async function findCity(name) {
    const params = new URLSearchParams({
        name: name,
        count: 1,
        language: "ru"
    });
    const response = await fetch("https://geocoding-api.open-meteo.com/v1/search?" + params);
    const data = await response.json();
    return data.results ? data.results[0] : null;
}

async function getWeatherAPI(latitude, longitude) {
    const params = new URLSearchParams({
        latitude: latitude,
        longitude: longitude,
        daily: [
            "temperature_2m_max",
            "snowfall_sum",
            "wind_gusts_10m_max"
        ].join(","),
        timezone: "auto",
        forecast_days: 7,
        wind_speed_unit: "ms"
    });

    const response = await fetch("https://api.open-meteo.com/v1/forecast?" + params);
    return await response.json();
}

function calculateSkiScore(tempMax, snowfall, windGusts) {
    let tempScore = 40;
    if (tempMax > 2) {
        tempScore = 0;
    } else if (tempMax > -3) {
        tempScore = Math.max(0, 40 - (tempMax - (-3)) * 5);
    } else if (tempMax < -10) {
        tempScore = Math.max(0, 40 - (-10 - tempMax) * 3);
    }

    let snowScore = 15;
    if (snowfall >= 2 && snowfall <= 10) {
        snowScore = 30;
    } else if (snowfall > 10 && snowfall <= 15) {
        snowScore = 20;
    } else if (snowfall > 15) {
        snowScore = 10;
    }

    let windScore = 0;
    if (windGusts <= 6) {
        windScore = 30;
    } else if (windGusts <= 12) {
        windScore = 15;
    }

    return Math.round(tempScore + snowScore + windScore);
}

function formatDate(dateStr) {
    const day = new Date(dateStr + "T00:00:00");
    return day.toLocaleDateString("ru-RU", {
        weekday: "short",
        day: "numeric",
        month: "long"
    });
}

compareBtn.addEventListener("click", async () => {
    message.textContent = "";
    recommendation.hidden = true;
    resultTable.hidden = true;

    const names = [search1.value.trim(), search2.value.trim(), search3.value.trim()];

    if (names.some(name => name === "")) {
        message.textContent = "Пожалуйста, введите названия всех трёх городов.";
        return;
    }

    try {
        const cities = await Promise.all(names.map(name => findCity(name)));

        const notFoundIndex = cities.findIndex(city => city === null);
        if (notFoundIndex !== -1) {
            message.textContent = `Город «${names[notFoundIndex]}» не найден. Проверьте написание.`;
            return;
        }

        const forecasts = await Promise.all(
            cities.map(city => getWeatherAPI(city.latitude, city.longitude))
        );

        const allDaysData = [];

        forecasts.forEach((data, cityIdx) => {
            const city = cities[cityIdx];
            const daily = data.daily;

            daily.time.forEach((date, dayIdx) => {
                const temp = daily.temperature_2m_max[dayIdx];
                const snow = daily.snowfall_sum[dayIdx];
                const wind = daily.wind_gusts_10m_max[dayIdx];
                const score = calculateSkiScore(temp, snow, wind);

                allDaysData.push({
                    date: formatDate(date),
                    rawDate: date,
                    cityName: city.name,
                    temp,
                    snow,
                    wind,
                    score
                });
            });
        });

        const bestOption = allDaysData.reduce((best, current) => 
            current.score > best.score ? current : best
        );

        renderResults(allDaysData, bestOption);
    } catch (error) {
        message.textContent = "Ошибка при загрузке данных. Попробуйте позже.";
        console.error(error);
    }
});

function renderResults(allDaysData, bestOption) {
    recommendation.hidden = false;
    recommendation.innerHTML = `
        Рекомендация для катания на лыжах:
        лучший вариант — отправиться в город ${bestOption.cityName} 
        в ${bestOption.date} (рейтинг: ${bestOption.score}/100 баллов). 
        Ожидается максимальная температура ${bestOption.temp}°C, выпадение снега ${bestOption.snow} см 
        и порывы ветра до ${bestOption.wind} м/с.
    `;

    allDaysData.sort((a, b) => a.rawDate.localeCompare(b.rawDate));
    tableBody.innerHTML = "";
    resultTable.hidden = false;

    allDaysData.forEach(item => {
        const tr = document.createElement("tr");
        if (item === bestOption) {
            tr.classList.add("best-day");
        }

        tr.innerHTML = `
            <td>${item.date}</td>
            <td>${item.cityName}</td>
            <td>${item.temp} °C</td>
            <td>${item.snow} см</td>
            <td>${item.wind} м/с</td>
            <td><strong>${item.score}</strong></td>
        `;
        tableBody.append(tr);
    });
}

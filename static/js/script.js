/* ============================================================
   САЙТ-ПІД-КЛЮЧ — front-end logic
   Секції: reveal-анімації, лічильники, FAQ-акордеон, степер процесу,
   квіз-модалка (4 кроки) з відправкою на /api/lead
   ============================================================ */
(function () {
  "use strict";

  /* ---------- 1. REVEAL ON SCROLL ---------- */
  const revealEls = document.querySelectorAll("[data-reveal]");
  if (revealEls.length) {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
    );
    revealEls.forEach((el) => revealObserver.observe(el));
  }

  /* ---------- 2. ANIMATED COUNTERS ---------- */
  const counterWrap = document.querySelector("[data-counters]");
  if (counterWrap) {
    const counterEls = counterWrap.querySelectorAll("[data-count]");

    function formatShort(num) {
      if (num >= 1000000) return (num / 1000000).toFixed(1).replace(/\.0$/, "") + "M";
      if (num >= 1000) return (num / 1000).toFixed(0) + "K";
      return String(num);
    }

    function animateCounter(el) {
      const target = parseFloat(el.dataset.count);
      const prefix = el.dataset.prefix || "";
      const suffix = el.dataset.suffix || "";
      const decimals = parseInt(el.dataset.decimals || "0", 10);
      const isShort = el.dataset.format === "short";
      const duration = 1400;
      const start = performance.now();

      function tick(now) {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3); // ease-out
        const current = target * eased;
        const display = isShort
          ? formatShort(Math.round(current))
          : current.toFixed(decimals);
        el.textContent = prefix + display + suffix;
        if (progress < 1) {
          requestAnimationFrame(tick);
        } else {
          const finalDisplay = isShort
            ? formatShort(target)
            : target.toFixed(decimals);
          el.textContent = prefix + finalDisplay + suffix;
        }
      }
      requestAnimationFrame(tick);
    }

    const countersObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            counterEls.forEach(animateCounter);
            countersObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4 }
    );
    countersObserver.observe(counterWrap);
  }

  /* ---------- 3. FAQ ACCORDION ---------- */
  document.querySelectorAll(".faq-item").forEach((item) => {
    const question = item.querySelector(".faq-item__q");
    question.addEventListener("click", () => {
      const isOpen = item.classList.contains("is-open");
      item
        .closest(".faq-list")
        .querySelectorAll(".faq-item")
        .forEach((i) => i.classList.remove("is-open"));
      if (!isOpen) item.classList.add("is-open");
    });
  });

  /* ---------- 4. PROCESS STEPPER (activates steps on scroll) ---------- */
  const stepper = document.querySelector("[data-stepper]");
  if (stepper) {
    const items = Array.from(stepper.querySelectorAll("[data-stepper-item]"));
    const fill = stepper.querySelector("[data-stepper-fill]");

    function updateStepper() {
      const viewportCenter = window.innerHeight * 0.6;
      let activeIndex = -1;
      items.forEach((item, i) => {
        const rect = item.getBoundingClientRect();
        if (rect.top < viewportCenter) activeIndex = i;
      });
      items.forEach((item, i) => {
        item.classList.toggle("is-active", i <= activeIndex);
      });
      if (fill) {
        const pct = items.length ? ((activeIndex + 1) / items.length) * 100 : 0;
        fill.style.width = Math.max(0, Math.min(100, pct)) + "%";
      }
    }
    window.addEventListener("scroll", updateStepper, { passive: true });
    window.addEventListener("resize", updateStepper);
    updateStepper();
  }

  /* ---------- 5. QUIZ MODAL ---------- */
  const modal = document.querySelector("[data-quiz-modal]");
  if (modal) {
    const form = modal.querySelector("[data-quiz-form]");
    const steps = Array.from(modal.querySelectorAll("[data-quiz-step]"));
    const progressFill = modal.querySelector("[data-quiz-progress]");
    const backBtn = modal.querySelector("[data-quiz-back]");
    const nextBtn = modal.querySelector("[data-quiz-next]");
    const submitBtn = modal.querySelector("[data-quiz-submit]");
    const planInput = modal.querySelector("[data-quiz-plan]");

    const questionSteps = steps.filter((s) => s.dataset.quizStep !== "done");
    let currentStep = 0;

    function openModal(plan) {
      modal.classList.add("is-open");
      modal.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      if (plan && planInput) planInput.value = plan;
      currentStep = 0;
      showStep(0);
    }

    function closeModal() {
      modal.classList.remove("is-open");
      modal.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
    }

    function showStep(index) {
      steps.forEach((s) => (s.hidden = true));
      const step = questionSteps[index];
      if (step) step.hidden = false;

      backBtn.hidden = index === 0;
      const isLast = index === questionSteps.length - 1;
      nextBtn.hidden = isLast;
      submitBtn.hidden = !isLast;

      const pct = ((index + 1) / questionSteps.length) * 100;
      if (progressFill) progressFill.style.width = pct + "%";
    }

    function showDoneStep() {
      steps.forEach((s) => (s.hidden = true));
      const doneStep = steps.find((s) => s.dataset.quizStep === "done");
      if (doneStep) doneStep.hidden = false;
      const nav = modal.querySelector(".modal__nav");
      if (nav) nav.hidden = true;
      if (progressFill) progressFill.style.width = "100%";
    }

    function validateCurrentStep() {
      const step = questionSteps[currentStep];
      const inputs = step.querySelectorAll("input[required]");
      for (const input of inputs) {
        if (input.type === "radio") {
          const group = step.querySelectorAll(`input[name="${input.name}"]`);
          const checked = Array.from(group).some((r) => r.checked);
          if (!checked) {
            input.focus();
            return false;
          }
        } else if (!input.value.trim()) {
          input.reportValidity ? input.reportValidity() : input.focus();
          return false;
        }
      }
      return true;
    }

    // Open triggers
    document.querySelectorAll("[data-open-quiz]").forEach((btn) => {
      btn.addEventListener("click", () => openModal(btn.dataset.plan || ""));
    });

    // Close triggers
    modal.querySelectorAll("[data-close-quiz]").forEach((el) => {
      el.addEventListener("click", closeModal);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("is-open")) closeModal();
    });

    nextBtn.addEventListener("click", () => {
      if (!validateCurrentStep()) return;
      if (currentStep < questionSteps.length - 1) {
        currentStep += 1;
        showStep(currentStep);
      }
    });

    backBtn.addEventListener("click", () => {
      if (currentStep > 0) {
        currentStep -= 1;
        showStep(currentStep);
      }
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!validateCurrentStep()) return;

      const formData = new FormData(form);
      const payload = Object.fromEntries(formData.entries());

      submitBtn.disabled = true;
      submitBtn.textContent = "Надсилаємо…";

      try {
        await fetch("/api/lead", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      } catch (err) {
        // Навіть якщо бекенд недоступний (наприклад, статичний хостинг),
        // не блокуємо користувача — просто показуємо подяку.
        console.warn("Не вдалося надіслати заявку на сервер:", err);
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Отримати розрахунок →";
        showDoneStep();
      }
    });
  }
})();

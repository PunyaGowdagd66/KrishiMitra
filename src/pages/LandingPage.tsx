import { Link } from 'react-router-dom';
import { ArrowRight, Sprout, CloudSun, Bug, IndianRupee, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LandingPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen bg-[#F5F7F3] text-[#14231B]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="bg-white/90 backdrop-blur border-b border-[#183B2B]/10 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="font-display text-xl font-bold tracking-tight text-[#183B2B] whitespace-nowrap shrink-0">
            KrishiMitra
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#14231B]/75" aria-label="Landing navigation">
            <a href="#features" className="hover:text-[#183B2B] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[#183B2B] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              How it Works
            </a>
            <a href="#intelligence" className="hover:text-[#183B2B] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Intelligence
            </a>
            <a href="#about" className="hover:text-[#183B2B] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              About Us
            </a>
          </nav>

          <div className="shrink-0">
            <Link
              to={isAuthenticated ? '/dashboard' : '/login'}
              className="px-4 py-2 rounded-lg bg-[#183B2B] hover:bg-[#347653] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
            >
              <span>{isAuthenticated ? 'Open Workspace' : 'Farmer Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-16 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#347653] mb-3">
              Indian Agriculture Advisory · INR Market Intelligence · Multilingual Guidance
            </p>
            <h1 className="font-display text-[clamp(2.25rem,4vw,3.75rem)] font-bold leading-[1.08] tracking-tight text-[#183B2B] [text-wrap:balance]">
              Grow Smarter. Harvest Better.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-[#14231B]/75 leading-relaxed max-w-xl">
              Your AI-powered farming companion for smarter decisions, healthier crops, and better agricultural income. Built for Indian field crops, regional weather patterns, Soil Health Cards, and APMC mandi planning.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/register"
                className="px-6 py-3 rounded-xl bg-[#183B2B] hover:bg-[#347653] text-white font-medium text-sm transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <span>Register Farmer Account</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="px-6 py-3 rounded-xl bg-white border border-[#183B2B]/20 hover:border-[#183B2B]/40 text-[#183B2B] font-medium text-sm transition-colors whitespace-nowrap shrink-0"
              >
                Sign In to Farm Dashboard
              </Link>
            </div>

            <div className="mt-8 pt-6 border-t border-[#183B2B]/10 grid grid-cols-3 gap-6 max-w-lg">
              <div>
                <div className="font-mono text-2xl font-semibold text-[#183B2B] tabular-nums">4 Agents</div>
                <div className="text-xs text-[#14231B]/65 mt-1">Crop, Weather, Pest & Market</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold text-[#183B2B] tabular-nums">6 Languages</div>
                <div className="text-xs text-[#14231B]/65 mt-1">English, Hindi & Regional</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold text-[#183B2B] tabular-nums">ICAR RAG</div>
                <div className="text-xs text-[#14231B]/65 mt-1">Cited Official Manuals</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] rounded-2xl overflow-hidden border border-[#183B2B]/10 bg-[#E8F3E5] relative">
              <img
                src="/src/assets/images/hero_indian_farmland_1796403953524.jpg"
                alt="Irrigated Indian rice and wheat farmland at sunrise"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-white">
                <div className="text-xs text-white/80">Baramati, Maharashtra · Kharif & Rabi Advisory</div>
                <div className="font-display text-lg font-semibold mt-0.5">
                  Plot-level guidance synced to soil pH, rainfall forecasts, and local mandi rates
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Asymmetric Bento Grid */}
      <section id="features" className="bg-white border-y border-[#183B2B]/10 py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#183B2B] tracking-tight">
              Four Specialist AI Modules Working Together
            </h2>
            <p className="mt-3 text-[#14231B]/70 text-base">
              Every recommendation combines your farm plot records, verified agricultural research, weather risks, and mandi economics before suggesting field action.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Marquee Wide Card */}
            <div className="lg:col-span-2 rounded-2xl border border-[#183B2B]/10 bg-[#F5F7F3] overflow-hidden grid grid-cols-1 md:grid-cols-2">
              <div className="p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-[#347653]">
                    <Bug className="w-4 h-4" />
                    <span>01. Crop Pest & Disease Detection</span>
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-[#183B2B] mt-3">
                    Visual Leaf Stress & Safe IPM Guidance
                  </h3>
                  <p className="mt-3 text-sm text-[#14231B]/75 leading-relaxed">
                    Capture or upload leaf photographs for vision-model analysis. KrishiMitra distinguishes probable symptom candidates from laboratory confirmation and connects directly to a Krishi Vigyan Kendra (KVK) review queue when certainty is low.
                  </p>
                </div>
                <div className="mt-6 text-xs text-[#14231B]/65">
                  Supported crops: Paddy, Wheat, Cotton, Soybean, Tomato, Sugarcane
                </div>
              </div>
              <div className="min-h-[240px] bg-[#E8F3E5]">
                <img
                  src="/src/assets/images/crop_disease_leaf_1796403954616.jpg"
                  alt="Rice leaf showing brown spot symptoms"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Soil Card */}
            <div className="rounded-2xl border border-[#183B2B]/10 bg-[#F5F7F3] overflow-hidden flex flex-col">
              <div className="h-44 bg-[#E8F3E5]">
                <img
                  src="/src/assets/images/soil_testing_lab_1796403954159.jpg"
                  alt="Soil pH testing and laboratory sample analysis"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex-1">
                <div className="flex items-center gap-2 text-xs font-medium text-[#347653]">
                  <CloudSun className="w-4 h-4" />
                  <span>02. Weather & Soil Intelligence</span>
                </div>
                <h3 className="font-display text-xl font-semibold text-[#183B2B] mt-2">
                  Soil Health Card + Rain-Aware Irrigation
                </h3>
                <p className="mt-2 text-sm text-[#14231B]/75 leading-relaxed">
                  Track pH, NPK, and organic carbon alongside 5-day rainfall forecasts so you never apply urea right before heavy rain.
                </p>
              </div>
            </div>

            {/* Market Card */}
            <div className="rounded-2xl border border-[#183B2B]/10 bg-[#F5F7F3] overflow-hidden flex flex-col">
              <div className="h-44 bg-[#E8F3E5]">
                <img
                  src="/src/assets/images/indian_mandi_harvest_1796403954409.jpg"
                  alt="Indian agricultural mandi wheat sacks"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex-1">
                <div className="flex items-center gap-2 text-xs font-medium text-[#347653]">
                  <IndianRupee className="w-4 h-4" />
                  <span>03. Mandi Market Intelligence</span>
                </div>
                <h3 className="font-display text-xl font-semibold text-[#183B2B] mt-2">
                  APMC Rate Comparison & Profit Estimator
                </h3>
                <p className="mt-2 text-sm text-[#14231B]/75 leading-relaxed">
                  Compare regional mandi rates in ₹/Quintal, inspect 6-month trends, and estimate net return per acre before harvest.
                </p>
              </div>
            </div>

            {/* AI Advisor Card */}
            <div className="lg:col-span-2 rounded-2xl border border-[#183B2B]/10 bg-[#183B2B] text-white p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-[#E8F3E5]">
                  <Sprout className="w-4 h-4" />
                  <span>04. Multi-Agent AI Farming Advisor (IBM Granite + RAG)</span>
                </div>
                <h3 className="font-display text-2xl font-semibold mt-3">
                  Structured 5-Part Agronomic Guidance Cited to ICAR Sources
                </h3>
                <p className="mt-3 text-sm text-white/80 leading-relaxed max-w-2xl">
                  Ask questions by text, document upload, or voice in English, Hindi, Kannada, Tamil, Telugu, or Marathi. Our coordinator resolves conflicting advice across crop, weather, pest, and market agents before answering.
                </p>
              </div>
              <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs text-[#E8F3E5]">
                <div className="border border-white/15 rounded-lg p-3">1. Problem Understanding</div>
                <div className="border border-white/15 rounded-lg p-3">2. Possible Causes</div>
                <div className="border border-white/15 rounded-lg p-3">3. Recommended Actions</div>
                <div className="border border-white/15 rounded-lg p-3">4. Safety Precautions</div>
                <div className="border border-white/15 rounded-lg p-3">5. KVK Escalation</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 py-16 lg:py-20">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-3xl font-bold text-[#183B2B] tracking-tight">
            How KrishiMitra Works From Sowing to Sale
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[
            {
              step: '01. Register Farm & Soil',
              desc: 'Enter your district, land area in acres, soil type, irrigation setup, and Soil Health Card values.',
            },
            {
              step: '02. Multi-Agent Analysis',
              desc: 'Four specialist agents inspect crop stage, local weather forecast, pest risk, and mandi prices simultaneously.',
            },
            {
              step: '03. Grounded ICAR Retrieval',
              desc: 'Vector RAG searches verified agricultural university and ICAR advisories with explicit source citations.',
            },
            {
              step: '04. Track & Harvest Smart',
              desc: 'Log irrigation and fertilizer milestones, monitor weather alerts, and time your APMC market sale.',
            },
          ].map((item) => (
            <div key={item.step} className="bg-white rounded-xl border border-[#183B2B]/10 p-6">
              <div className="font-display font-semibold text-base text-[#183B2B]">{item.step}</div>
              <p className="mt-2 text-sm text-[#14231B]/75 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Intelligence & Benefits / About Us */}
      <section id="intelligence" className="bg-[#E8F3E5]/60 border-t border-[#183B2B]/10 py-16">
        <div id="about" className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <h2 className="font-display text-3xl font-bold text-[#183B2B] tracking-tight">
              Transparent AI Built With Safety & Regional Honesty
            </h2>
            <p className="mt-4 text-[#14231B]/80 leading-relaxed">
              KrishiMitra never invents weather station numbers, mandi prices, or laboratory disease certainty. Live integrations are clearly distinguished from sample reference data, and IBM Granite watsonx.ai runs in explicit Demo Mode until cloud credentials are connected.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-[#14231B]">
              {[
                'Supports acres, hectares, kilograms, quintals, °C, and INR (₹)',
                'Built-in conflict resolution between rainfall alerts and fertilizer scheduling',
                'Role-based access control for Farmers and Agricultural Administrators',
              ].map((pt) => (
                <li key={pt} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#347653] shrink-0 mt-0.5" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#183B2B]/10 p-6 sm:p-8">
            <h3 className="font-display text-xl font-semibold text-[#183B2B]">Ready to manage your fields?</h3>
            <p className="mt-2 text-sm text-[#14231B]/75">
              Create your farmer account in under a minute or explore the live Maharashtra demo farm profile.
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <Link
                to="/register"
                className="w-full py-2.5 px-4 rounded-lg bg-[#183B2B] hover:bg-[#347653] text-white text-sm font-medium text-center transition-colors"
              >
                Create Free Farmer Account
              </Link>
              <Link
                to="/login"
                className="w-full py-2.5 px-4 rounded-lg border border-[#183B2B]/20 hover:bg-[#F5F7F3] text-[#183B2B] text-sm font-medium text-center transition-colors"
              >
                Sign In (Demo Farmer Available)
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-[#183B2B]/10 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#14231B]/65">
          <div>KrishiMitra – AI Smart Farming Assistant · Built for Indian Agriculture</div>
          <div className="flex items-center gap-6">
            <Link to="/login" className="hover:text-[#183B2B]">Farmer Login</Link>
            <Link to="/register" className="hover:text-[#183B2B]">Register</Link>
            <Link to="/admin-setup" className="hover:text-[#183B2B]">Admin Setup</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

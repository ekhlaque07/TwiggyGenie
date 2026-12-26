
import {
  ArrowRight,
  Clock3,
  MapPin,
  MessageCircle,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import './Dashboard.css';

const features = [
  {
    icon: MessageCircle,
    title: 'Chat with Genie',
    description: 'Tell Genie what you are craving. Get food suggestions through a natural conversation.',
    action: 'Start chatting',
    path: '/chat',
    className: 'feature-orange',
  },
  {
    icon: Utensils,
    title: 'Explore Restaurants',
    description: 'Discover restaurants and explore dishes available around you.',
    action: 'Explore food',
    path: '/restaurants',
    className: 'feature-green',
  },
  {
    icon: Clock3,
    title: 'Track Your Orders',
    description: 'Keep track of your orders and revisit your previous food choices.',
    action: 'View orders',
    path: '/orders',
    className: 'feature-yellow',
  },
];

export default function Dashboard() {
  const navigate = useNavigate();

  return (
    <div className="dashboard-page">
      <section className="dashboard-hero">
        <div className="hero-content">
          <div className="hero-badge">
            <Sparkles size={13} />
            YOUR PERSONAL FOOD ASSISTANT
          </div>

          <h2>
            Good food starts
            <br />
            with <span>a little magic.</span>
          </h2>

          <p>
            Cravings? Preferences? Not sure what to eat?
            Just tell Genie. Let's find something delicious.
          </p>

          <button
            className="hero-button"
            onClick={() => navigate('/chat')}
          >
            <MessageCircle size={17} />
            Chat with Twiggy Genie
            <ArrowRight size={17} />
          </button>

          <div className="hero-location">
            <MapPin size={14} />
            Discover food around you
          </div>
        </div>

        <div className="hero-illustration" aria-hidden="true">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-food-circle">
            <span>🍜</span>
          </div>
          <span className="floating-food food-one">🍕</span>
          <span className="floating-food food-two">🥗</span>
          <span className="floating-food food-three">🍔</span>
          <span className="floating-sparkle sparkle-one">✦</span>
          <span className="floating-sparkle sparkle-two">✧</span>
        </div>

        <div className="hero-decoration hero-decoration-one" />
        <div className="hero-decoration hero-decoration-two" />
      </section>

      <section className="dashboard-intro">
        <div>
          <span className="section-eyebrow">LET'S GET STARTED</span>
          <h2>What can Genie help you with?</h2>
          <p>Everything you need for a better food-ordering experience.</p>
        </div>
      </section>

      <section className="dashboard-features">
        {features.map((feature) => {
          const Icon = feature.icon;

          return (
            <article className="feature-card app-card" key={feature.title}>
              <div className={`feature-icon ${feature.className}`}>
                <Icon size={22} />
              </div>

              <h3>{feature.title}</h3>
              <p>{feature.description}</p>

              <button
                className="feature-action"
                onClick={() => navigate(feature.path)}
              >
                {feature.action}
                <ArrowRight size={15} />
              </button>
            </article>
          );
        })}
      </section>

      <section className="dashboard-bottom-banner">
        <div className="bottom-banner-icon">
          <Sparkles size={21} />
        </div>
        <div>
          <h3>Your next favourite meal is waiting.</h3>
          <p>Let an AI-powered food companion help you decide.</p>
        </div>
        <button
          className="app-button"
          onClick={() => navigate('/chat')}
        >
          Find my food <ArrowRight size={16} />
        </button>
      </section>
    </div>
  );
}

export default function SoundWave({ active }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", height: 40, margin: "16px 0" }}>
      {[...Array(10)].map((_, i) => (
        <div
          key={i}
          style={{
            width: 6,
            margin: "0 2px",
            height: active
              ? `${20 + Math.round(Math.random() * 20)}px`
              : "20px",
            background: "#2196f3",
            borderRadius: 3,
            transition: "height 0.2s",
            animation: active ? `wave 0.5s infinite linear` : "none"
          }}
        />
      ))}
      <style>
        {`
          @keyframes wave {
            0% { height: 20px; }
            50% { height: 40px; }
            100% { height: 20px; }
          }
        `}
      </style>
    </div>
  );
}
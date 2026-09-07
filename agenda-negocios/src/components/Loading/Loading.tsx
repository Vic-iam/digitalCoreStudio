import { TailSpin } from "react-loader-spinner";
import styles from "./Loading.module.css";

type LoadingProps = {
  label?: string;
  size?: "sm" | "md" | "lg";
  inline?: boolean;
};

export default function Loading({
  label = "Cargando...",
  size = "md",
  inline = false,
}: LoadingProps) {
  const spinnerSize = {
    sm: 16,
    md: 22,
    lg: 32,
  }[size];

  return (
    <div
      className={`${styles.wrapper} ${inline ? styles.inline : ""} ${styles[size]}`}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <TailSpin
        visible={true}
        height={spinnerSize}
        width={spinnerSize}
        color={inline ? "#19352d" : "#edc85b"}
        ariaLabel={label}
        radius="1"
        wrapperStyle={{}}
        wrapperClass=""
      />
      <span className={styles.text}>{label}</span>
    </div>
  );
}

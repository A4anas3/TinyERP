import React from "react";
export const Button = React.forwardRef(({ className = "", ...props }, ref) => (
  <button ref={ref} className={`inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-sm font-medium ${className}`} {...props} />
));
Button.displayName = "Button";
export default Button;

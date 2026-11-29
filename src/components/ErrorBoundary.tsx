import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** 兜底：渲染异常时给出可恢复的界面，而不是整窗空白。 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('界面渲染失败', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="crash">
          <div className="crash__card">
            <div className="crash__title">界面出了点问题</div>
            <div className="crash__desc">{this.state.error.message}</div>
            <button className="btn btn--primary" onClick={() => window.location.reload()}>
              重新载入
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';

export default function useLectureLibrary(mapLecture) {
  const [items, setItems] = useState([]);
  const [state, setState] = useState({ loading: true, error: '' });
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => {
    setState({ loading: true, error: '' });
    setRevision(value => value + 1);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    api.getStudentLectures({ signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return;
      setItems(data.map(mapLecture));
      setState({ loading: false, error: '' });
    }).catch(err => {
      if (!controller.signal.aborted) setState({ loading: false, error: err.message });
    });
    return () => controller.abort();
  }, [mapLecture, revision]);
  return { items, setItems, ...state, refresh };
}

/** 项目介绍与管理员预览共用图注和原图入口，首张图提前加载。 */
export default function ProjectFigure({
    shot,
    first = false,
}: {
    /** 作者保存的截图、标题和读图说明。 */ shot: { imageUrl: string; title: string; caption: string };
    /** 首张图紧随项目简介，后续图册按需加载。 */ first?: boolean;
}) {
    return (
        <figure className="project-figure">
            <a href={shot.imageUrl} aria-label={"查看原图：" + shot.title}>
                <img
                    src={shot.imageUrl}
                    alt={shot.title}
                    loading={first ? "eager" : "lazy"}
                    decoding="async"
                />
            </a>
            <figcaption>
                <strong>{shot.title}</strong>
                {shot.caption && <p>{shot.caption}</p>}
            </figcaption>
        </figure>
    );
}

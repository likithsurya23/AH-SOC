import posixpath
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple


@dataclass
class FSNode:
    name: str
    is_dir: bool
    permissions: str
    owner: str = "root"
    group: str = "root"
    content: str = ""
    children: Dict[str, "FSNode"] = field(default_factory=dict)

    @property
    def size(self) -> int:
        return 4096 if self.is_dir else len(self.content.encode("utf-8"))


class SyntheticFilesystem:
    """In-memory, per-session isolated synthetic Linux filesystem."""

    def __init__(self, username: str = "root") -> None:
        self.username = username
        self.home_dir = "/root" if username == "root" else f"/home/{username}"
        self.cwd = self.home_dir
        self.root = self._build_initial_tree()

    def _build_initial_tree(self) -> FSNode:
        root = FSNode(name="/", is_dir=True, permissions="drwxr-xr-x")

        def ensure_dir(path: str) -> FSNode:
            parts = [p for p in path.split("/") if p]
            cur = root
            for part in parts:
                if part not in cur.children:
                    cur.children[part] = FSNode(
                        name=part, is_dir=True, permissions="drwxr-xr-x"
                    )
                cur = cur.children[part]
            return cur

        def put_file(path: str, content: str, permissions: str = "-rw-r--r--") -> None:
            parent_path, fname = posixpath.split(path)
            parent = ensure_dir(parent_path)
            parent.children[fname] = FSNode(
                name=fname,
                is_dir=False,
                permissions=permissions,
                content=content,
            )

        ensure_dir("/bin")
        ensure_dir("/usr/bin")
        ensure_dir("/tmp")
        ensure_dir("/var/log")
        ensure_dir(self.home_dir)

        put_file("/etc/hostname", "srv-prod-01\n")
        put_file(
            "/etc/os-release",
            'PRETTY_NAME="Ubuntu 22.04.4 LTS"\nNAME="Ubuntu"\nVERSION_ID="22.04"\nID=ubuntu\n',
        )
        put_file(
            "/etc/passwd",
            "root:x:0:0:root:/root:/bin/bash\n"
            "daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin\n"
            "ubuntu:x:1000:1000:Ubuntu:/home/ubuntu:/bin/bash\n",
        )
        put_file(
            "/var/log/auth.log",
            "Dec 17 09:14:22 srv-prod-01 sshd[1042]: Server listening on 0.0.0.0 port 22.\n",
            permissions="-rw-r-----",
        )
        put_file(
            f"{self.home_dir}/notes.txt",
            "Maintenance window scheduled for 02:00 UTC.\n",
            permissions="-rw-------",
        )
        return root

    def resolve_path(self, raw_path: str) -> str:
        if not raw_path or raw_path == "~":
            return self.home_dir
        if raw_path.startswith("~/"):
            raw_path = posixpath.join(self.home_dir, raw_path[2:])
        if not raw_path.startswith("/"):
            raw_path = posixpath.join(self.cwd, raw_path)
        return posixpath.normpath(raw_path)

    def _get_node(self, abs_path: str) -> Optional[FSNode]:
        if abs_path == "/":
            return self.root
        parts = [p for p in abs_path.split("/") if p]
        cur = self.root
        for part in parts:
            if not cur.is_dir or part not in cur.children:
                return None
            cur = cur.children[part]
        return cur

    def cd(self, target: str) -> Tuple[int, str]:
        resolved = self.resolve_path(target)
        node = self._get_node(resolved)
        if node is None:
            return 1, f"bash: cd: {target}: No such file or directory\n"
        if not node.is_dir:
            return 1, f"bash: cd: {target}: Not a directory\n"
        self.cwd = resolved
        return 0, ""

    def ls(self, args: List[str]) -> Tuple[int, str]:
        show_all = any(a.startswith("-") and "a" in a for a in args)
        long_fmt = any(a.startswith("-") and "l" in a for a in args)
        targets = [a for a in args if not a.startswith("-")]
        target = targets[0] if targets else self.cwd
        resolved = self.resolve_path(target)
        node = self._get_node(resolved)

        if node is None:
            return 2, f"ls: cannot access '{target}': No such file or directory\n"
        if not node.is_dir:
            if long_fmt:
                return 0, f"{node.permissions} 1 {node.owner} {node.group} {node.size:5d} Dec 17 09:00 {node.name}\n"
            return 0, f"{node.name}\n"

        entries = sorted(node.children.values(), key=lambda n: n.name)
        if not long_fmt:
            names: List[str] = [".", ".."] if show_all else []
            names.extend(e.name for e in entries)
            return 0, ("  ".join(names) + "\n") if names else ""

        lines: List[str] = [f"total {len(entries) * 4}"]
        if show_all:
            lines.append("drwxr-xr-x 2 root root  4096 Dec 17 09:00 .")
            lines.append("drwxr-xr-x 2 root root  4096 Dec 17 09:00 ..")
        for entry in entries:
            lines.append(
                f"{entry.permissions} 1 {entry.owner} {entry.group} {entry.size:5d} Dec 17 09:00 {entry.name}"
            )
        return 0, "\n".join(lines) + "\n"

    def cat(self, target: str) -> Tuple[int, str]:
        resolved = self.resolve_path(target)
        node = self._get_node(resolved)
        if node is None:
            return 1, f"cat: {target}: No such file or directory\n"
        if node.is_dir:
            return 1, f"cat: {target}: Is a directory\n"
        return 0, node.content

    def mkdir(self, target: str) -> Tuple[int, str]:
        resolved = self.resolve_path(target)
        if resolved == "/" or self._get_node(resolved) is not None:
            return 1, f"mkdir: cannot create directory '{target}': File exists\n"
        parent_path, name = posixpath.split(resolved)
        parent = self._get_node(parent_path)
        if parent is None or not parent.is_dir:
            return 1, f"mkdir: cannot create directory '{target}': No such file or directory\n"
        parent.children[name] = FSNode(name=name, is_dir=True, permissions="drwxr-xr-x")
        return 0, ""

    def touch(self, target: str) -> Tuple[int, str]:
        resolved = self.resolve_path(target)
        existing = self._get_node(resolved)
        if existing is not None:
            return 0, ""
        parent_path, name = posixpath.split(resolved)
        parent = self._get_node(parent_path)
        if parent is None or not parent.is_dir:
            return 1, f"touch: cannot touch '{target}': No such file or directory\n"
        parent.children[name] = FSNode(name=name, is_dir=False, permissions="-rw-r--r--")
        return 0, ""

    def write_file(self, target: str, content: str) -> Tuple[int, str]:
        resolved = self.resolve_path(target)
        parent_path, name = posixpath.split(resolved)
        parent = self._get_node(parent_path)
        if parent is None or not parent.is_dir:
            return 1, f"bash: {target}: No such file or directory\n"
        parent.children[name] = FSNode(
            name=name, is_dir=False, permissions="-rw-r--r--", content=content
        )
        return 0, ""

    def rm(self, target: str, recursive: bool = False) -> Tuple[int, str]:
        resolved = self.resolve_path(target)
        if resolved == "/":
            return 1, "rm: it is dangerous to operate recursively on '/'\n"
        parent_path, name = posixpath.split(resolved)
        parent = self._get_node(parent_path)
        if parent is None or name not in parent.children:
            return 1, f"rm: cannot remove '{target}': No such file or directory\n"
        node = parent.children[name]
        if node.is_dir and not recursive:
            return 1, f"rm: cannot remove '{target}': Is a directory\n"
        del parent.children[name]
        return 0, ""
